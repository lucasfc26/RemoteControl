import ExpoModulesCore
import Foundation

/// Ponte JS ↔ iOS do Smart Remote. Bytes trafegam em base64.
public class SmartRemoteNativeModule: Module {
  private lazy var tls = TLSConnections { [weak self] event, body in
    self?.sendEvent(event, body)
  }
  private lazy var bonjour = BonjourDiscovery { [weak self] event, body in
    self?.sendEvent(event, body)
  }

  public func definition() -> ModuleDefinition {
    Name("SmartRemoteNative")

    Events("onSocketData", "onSocketClose", "onDiscovery")

    // MARK: Keychain / identidade

    AsyncFunction("getCertificate") { (alias: String) -> String? in
      KeychainStore.certificateData(alias: alias)?.base64EncodedString()
    }

    AsyncFunction("generateKeyPair") { (alias: String) -> String in
      try Self.wrap { try KeychainStore.generateKeyPair(alias: alias).base64EncodedString() }
    }

    AsyncFunction("sign") { (alias: String, dataBase64: String) -> String in
      try Self.wrap {
        guard let data = Data(base64Encoded: dataBase64) else { throw NativeError(code: "INVALID", message: "Base64 inválido.") }
        return try KeychainStore.sign(alias: alias, data: data).base64EncodedString()
      }
    }

    AsyncFunction("storeCertificate") { (alias: String, certBase64: String) in
      try Self.wrap {
        guard let der = Data(base64Encoded: certBase64) else { throw NativeError(code: "INVALID", message: "Base64 inválido.") }
        try KeychainStore.storeCertificate(alias: alias, der: der)
        _ = try KeychainStore.identity(alias: alias) // confirma que a identidade TLS foi formada
      }
    }

    AsyncFunction("deleteIdentity") { (alias: String) in
      KeychainStore.deleteIdentity(alias: alias)
    }

    AsyncFunction("secretGet") { (key: String) -> String? in
      KeychainStore.secretGet(key)
    }

    AsyncFunction("secretSet") { (key: String, value: String) in
      try Self.wrap { try KeychainStore.secretSet(key, value) }
    }

    AsyncFunction("secretRemove") { (key: String) in
      KeychainStore.secretRemove(key)
    }

    Function("randomBytes") { (count: Int) -> String in
      try Self.wrap { try KeychainStore.randomBytes(count).base64EncodedString() }
    }

    // MARK: TLS

    AsyncFunction("tlsConnect") { (id: String, host: String, port: Int, alias: String, pin: String?, timeoutMs: Int, promise: Promise) in
      let identity: SecIdentity
      do {
        identity = try KeychainStore.identity(alias: alias)
      } catch let error as NativeError {
        promise.reject(error.code, error.message)
        return
      } catch {
        promise.reject("KEYCHAIN", error.localizedDescription)
        return
      }
      self.tls.connect(
        id: id, host: host, port: port, identity: identity, pin: pin, timeoutMs: timeoutMs,
        resolve: { promise.resolve(nil) },
        reject: { code, message in promise.reject(code, message) }
      )
    }

    AsyncFunction("tlsWrite") { (id: String, dataBase64: String, promise: Promise) in
      guard let data = Data(base64Encoded: dataBase64) else {
        promise.reject("INVALID", "Base64 inválido.")
        return
      }
      self.tls.write(id: id, data: data, resolve: { promise.resolve(nil) }, reject: { code, message in promise.reject(code, message) })
    }

    AsyncFunction("tlsClose") { (id: String) in
      self.tls.close(id: id)
    }

    Function("tlsPeerCertificate") { (id: String) -> String? in
      self.tls.peerCertificate(id: id)?.base64EncodedString()
    }

    // MARK: Bonjour

    AsyncFunction("startDiscovery") { (serviceTypes: [String]) in
      self.bonjour.start(serviceTypes: serviceTypes)
    }

    AsyncFunction("stopDiscovery") {
      self.bonjour.stop()
    }

    OnDestroy {
      self.tls.closeAll()
      self.bonjour.stop()
    }
  }

  private static func wrap<T>(_ body: () throws -> T) throws -> T {
    do {
      return try body()
    } catch let error as NativeError {
      throw Exception(name: error.code, description: error.message, code: error.code)
    }
  }
}
