import CryptoKit
import Foundation
import Network
import Security

/// Conexões TLS com certificado de cliente (Network.framework).
///
/// Verificação do servidor: a TV usa certificado autoassinado, então não há
/// cadeia de CA. Com `pin`, só aceita o certificado cujo SHA-256 coincide com
/// o fixado no pareamento. Sem `pin` (somente na porta de pareamento), aceita
/// para que o código exibido na TV prove a identidade (ver pairingSecret.ts).
final class TLSConnections: @unchecked Sendable {
  typealias Emit = (_ event: String, _ body: [String: Any?]) -> Void

  private final class Entry: @unchecked Sendable {
    var connection: NWConnection?
    var peerCertificate: Data?
    var pinMismatch = false
    var ready = false
    var finished = false
  }

  private let queue = DispatchQueue(label: "com.lucasfc26.smartremote.tls")
  private var entries: [String: Entry] = [:]
  private let emit: Emit

  init(emit: @escaping Emit) {
    self.emit = emit
  }

  func connect(
    id: String,
    host: String,
    port: Int,
    identity: SecIdentity,
    pin: String?,
    timeoutMs: Int,
    resolve: @escaping () -> Void,
    reject: @escaping (_ code: String, _ message: String) -> Void
  ) {
    guard let nwPort = NWEndpoint.Port(rawValue: UInt16(clamping: port)) else {
      reject("UNKNOWN", "Porta inválida.")
      return
    }
    let tls = NWProtocolTLS.Options()
    let sec = tls.securityProtocolOptions
    sec_protocol_options_set_min_tls_protocol_version(sec, .TLSv12)
    if let secIdentity = sec_identity_create(identity) {
      sec_protocol_options_set_local_identity(sec, secIdentity)
    }

    let entry = Entry()

    sec_protocol_options_set_verify_block(sec, { _, trust, complete in
      let secTrust = sec_trust_copy_ref(trust).takeRetainedValue()
      guard let chain = SecTrustCopyCertificateChain(secTrust) as? [SecCertificate], let leaf = chain.first else {
        complete(false)
        return
      }
      let der = SecCertificateCopyData(leaf) as Data
      entry.peerCertificate = der
      if let pin, !pin.isEmpty {
        let actual = SHA256.hash(data: der).map { String(format: "%02x", $0) }.joined()
        if actual != pin.lowercased() {
          entry.pinMismatch = true
          complete(false)
          return
        }
      }
      complete(true)
    }, queue)

    let tcp = NWProtocolTCP.Options()
    tcp.connectionTimeout = max(1, timeoutMs / 1000)
    tcp.noDelay = true
    let parameters = NWParameters(tls: tls, tcp: tcp)
    let connection = NWConnection(host: NWEndpoint.Host(host), port: nwPort, using: parameters)
    entry.connection = connection

    var settled = false
    let settleReject: (String, String) -> Void = { [weak self] code, message in
      guard !settled else { return }
      settled = true
      entry.finished = true
      connection.cancel()
      self?.entries[id] = nil
      reject(code, message)
    }

    connection.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        guard !settled else { return }
        settled = true
        entry.ready = true
        resolve()
        self.receive(id: id, entry: entry)
      case .waiting(let error):
        if case .localNetworkDenied? = connection.currentPath?.unsatisfiedReason {
          settleReject("LOCAL_NETWORK_DENIED", "Permissão de Rede Local negada.")
        } else if !settled {
          let mapped = Self.map(error, entry: entry)
          // Recusas definitivas não adiantam esperar.
          if mapped.code == "REFUSED" || mapped.code == "TLS" || mapped.code == "CERT_MISMATCH" {
            settleReject(mapped.code, mapped.message)
          }
        }
      case .failed(let error):
        let mapped = Self.map(error, entry: entry)
        if !settled {
          settleReject(mapped.code, mapped.message)
        } else {
          self.finish(id: id, entry: entry, code: mapped.code, message: mapped.message)
        }
      case .cancelled:
        if settled { self.finish(id: id, entry: entry, code: nil, message: nil) }
      default:
        break
      }
    }

    queue.async {
      self.entries[id] = entry
      connection.start(queue: self.queue)
    }
    queue.asyncAfter(deadline: .now() + .milliseconds(timeoutMs)) {
      if !settled { settleReject("TIMEOUT", "Tempo esgotado ao conectar.") }
    }
  }

  func write(id: String, data: Data, resolve: @escaping () -> Void, reject: @escaping (String, String) -> Void) {
    queue.async {
      guard let entry = self.entries[id], let connection = entry.connection, entry.ready, !entry.finished else {
        reject("CLOSED", "Conexão fechada.")
        return
      }
      connection.send(content: data, completion: .contentProcessed { error in
        if let error {
          let mapped = Self.map(error, entry: entry)
          reject(mapped.code, mapped.message)
        } else {
          resolve()
        }
      })
    }
  }

  func close(id: String) {
    queue.async {
      guard let entry = self.entries[id] else { return }
      entry.connection?.cancel()
      self.finish(id: id, entry: entry, code: nil, message: nil)
    }
  }

  func peerCertificate(id: String) -> Data? {
    queue.sync { entries[id]?.peerCertificate }
  }

  func closeAll() {
    queue.async {
      for (id, entry) in self.entries {
        entry.connection?.cancel()
        self.finish(id: id, entry: entry, code: nil, message: nil)
      }
    }
  }

  private func receive(id: String, entry: Entry) {
    guard let connection = entry.connection else { return }
    connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] data, _, isComplete, error in
      guard let self else { return }
      if let data, !data.isEmpty {
        self.emit("onSocketData", ["id": id, "data": data.base64EncodedString()])
      }
      if let error {
        let mapped = Self.map(error, entry: entry)
        connection.cancel()
        self.finish(id: id, entry: entry, code: mapped.code, message: mapped.message)
      } else if isComplete {
        connection.cancel()
        self.finish(id: id, entry: entry, code: nil, message: nil)
      } else if !entry.finished {
        self.receive(id: id, entry: entry)
      }
    }
  }

  /// Sempre chamado na fila `queue`.
  private func finish(id: String, entry: Entry, code: String?, message: String?) {
    guard !entry.finished else { return }
    entry.finished = true
    entries[id] = nil
    emit("onSocketClose", ["id": id, "code": code, "message": message])
  }

  private static func map(_ error: NWError, entry: Entry) -> (code: String, message: String) {
    if entry.pinMismatch {
      return ("CERT_MISMATCH", "Certificado da TV diferente do fixado.")
    }
    switch error {
    case .posix(let code):
      switch code {
      case .ECONNREFUSED: return ("REFUSED", "Conexão recusada pela TV.")
      case .ECONNRESET, .EPIPE: return (entry.ready ? "RESET" : "TLS", "Conexão reiniciada pela TV.")
      case .ETIMEDOUT: return ("TIMEOUT", "Tempo esgotado.")
      case .EHOSTUNREACH, .ENETUNREACH, .EHOSTDOWN, .ENETDOWN: return ("UNREACHABLE", "TV inacessível na rede.")
      default: return ("UNKNOWN", error.localizedDescription)
      }
    case .tls:
      return ("TLS", "Falha no handshake TLS: \(error.localizedDescription)")
    case .dns:
      return ("UNREACHABLE", "Endereço não encontrado.")
    default:
      return ("UNKNOWN", error.localizedDescription)
    }
  }
}
