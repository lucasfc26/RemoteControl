import Foundation
import Network

/// Descoberta Bonjour/mDNS com NWBrowser. Os tipos procurados precisam estar em
/// NSBonjourServices (app.config.ts). Não exige o entitlement de multicast.
/// O endereço IPv4 e a porta são obtidos resolvendo o serviço com NetService.
final class BonjourDiscovery: NSObject, NetServiceDelegate, @unchecked Sendable {
  typealias Emit = (_ event: String, _ body: [String: Any?]) -> Void

  private var browsers: [NWBrowser] = []
  private var resolving: [NetService] = []
  private let queue = DispatchQueue(label: "com.lucasfc26.smartremote.bonjour")
  private let emit: Emit

  init(emit: @escaping Emit) {
    self.emit = emit
  }

  func start(serviceTypes: [String]) {
    stop()
    for type in serviceTypes {
      let browser = NWBrowser(for: .bonjourWithTXTRecord(type: type, domain: "local."), using: .tcp)
      browser.stateUpdateHandler = { [weak self] state in
        switch state {
        case .waiting(let error), .failed(let error):
          if case .dns(let code) = error, code == kDNSServiceErr_PolicyDenied {
            self?.emit("onDiscovery", ["type": "error", "code": "LOCAL_NETWORK_DENIED", "message": "Permissão de Rede Local negada."])
          } else if case .failed = state {
            self?.emit("onDiscovery", ["type": "error", "code": "DISCOVERY", "message": error.localizedDescription])
          }
        default:
          break
        }
      }
      browser.browseResultsChangedHandler = { [weak self] _, changes in
        for change in changes {
          switch change {
          case .added(let result):
            self?.handleAdded(result, type: type)
          case .removed(let result):
            if case let .service(name, _, _, _) = result.endpoint {
              self?.emit("onDiscovery", ["type": "lost", "name": name, "serviceType": type])
            }
          default:
            break
          }
        }
      }
      browser.start(queue: queue)
      browsers.append(browser)
    }
  }

  func stop() {
    browsers.forEach { $0.cancel() }
    browsers.removeAll()
    DispatchQueue.main.async {
      self.resolving.forEach { $0.stop() }
      self.resolving.removeAll()
    }
  }

  private func handleAdded(_ result: NWBrowser.Result, type: String) {
    guard case let .service(name, serviceType, domain, _) = result.endpoint else { return }
    var txt: [String: String] = [:]
    if case let .bonjour(record) = result.metadata {
      for (key, entry) in record.dictionary { txt[key] = entry }
    }
    DispatchQueue.main.async {
      let service = NetService(domain: domain, type: serviceType, name: name)
      service.delegate = self
      self.pendingTxt[ObjectIdentifier(service)] = (type, txt)
      self.resolving.append(service)
      service.resolve(withTimeout: 5)
    }
  }

  private var pendingTxt: [ObjectIdentifier: (String, [String: String])] = [:]

  func netServiceDidResolveAddress(_ sender: NetService) {
    guard let (type, txt) = pendingTxt.removeValue(forKey: ObjectIdentifier(sender)) else { return }
    resolving.removeAll { $0 === sender }
    let ipv4 = (sender.addresses ?? []).compactMap(Self.ipv4String).first
    guard let host = ipv4 else { return }
    emit("onDiscovery", [
      "type": "found",
      "name": sender.name,
      "serviceType": type,
      "host": host,
      "port": sender.port,
      "txt": txt,
    ])
  }

  func netService(_ sender: NetService, didNotResolve errorDict: [String: NSNumber]) {
    pendingTxt.removeValue(forKey: ObjectIdentifier(sender))
    resolving.removeAll { $0 === sender }
  }

  private static func ipv4String(_ data: Data) -> String? {
    data.withUnsafeBytes { raw -> String? in
      guard let base = raw.baseAddress, raw.count >= MemoryLayout<sockaddr_in>.size else { return nil }
      let sa = base.assumingMemoryBound(to: sockaddr.self)
      guard sa.pointee.sa_family == sa_family_t(AF_INET) else { return nil }
      var addr = base.assumingMemoryBound(to: sockaddr_in.self).pointee.sin_addr
      var buffer = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
      guard inet_ntop(AF_INET, &addr, &buffer, socklen_t(INET_ADDRSTRLEN)) != nil else { return nil }
      return String(cString: buffer)
    }
  }
}
