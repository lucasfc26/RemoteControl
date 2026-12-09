import Foundation
import Security

/// Erros com código estável, repassados ao JavaScript.
struct NativeError: Error {
  let code: String
  let message: String
}

/// Identidade TLS do app (chave RSA + certificado) e pequenos segredos no Keychain.
/// Tudo com `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`: não vai para
/// backups nem para outros aparelhos.
enum KeychainStore {
  private static let accessible = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
  private static let secretService = "com.lucasfc26.smartremote.secrets"

  private static func tag(_ alias: String) -> Data {
    Data("com.lucasfc26.smartremote.key.\(alias)".utf8)
  }

  // MARK: - Chave privada

  /// Gera um par RSA 2048 permanente e retorna a chave pública em PKCS#1 DER.
  static func generateKeyPair(alias: String) throws -> Data {
    deleteKey(alias: alias)
    let attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeRSA,
      kSecAttrKeySizeInBits as String: 2048,
      kSecPrivateKeyAttrs as String: [
        kSecAttrIsPermanent as String: true,
        kSecAttrApplicationTag as String: tag(alias),
        kSecAttrLabel as String: alias,
        kSecAttrAccessible as String: accessible,
      ],
    ]
    var error: Unmanaged<CFError>?
    guard let privateKey = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
      throw NativeError(code: "KEYCHAIN", message: "Falha ao gerar chave: \(error?.takeRetainedValue().localizedDescription ?? "?")")
    }
    guard let publicKey = SecKeyCopyPublicKey(privateKey),
          let der = SecKeyCopyExternalRepresentation(publicKey, &error) as Data? else {
      throw NativeError(code: "KEYCHAIN", message: "Falha ao exportar chave pública.")
    }
    return der // Para RSA, a representação externa é RSAPublicKey (PKCS#1).
  }

  static func privateKey(alias: String) -> SecKey? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag(alias),
      kSecAttrKeyType as String: kSecAttrKeyTypeRSA,
      kSecAttrKeyClass as String: kSecAttrKeyClassPrivate,
      kSecReturnRef as String: true,
    ]
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let item else { return nil }
    return (item as! SecKey)
  }

  static func sign(alias: String, data: Data) throws -> Data {
    guard let key = privateKey(alias: alias) else {
      throw NativeError(code: "KEYCHAIN", message: "Chave do cliente não encontrada.")
    }
    var error: Unmanaged<CFError>?
    guard let signature = SecKeyCreateSignature(key, .rsaSignatureMessagePKCS1v15SHA256, data as CFData, &error) as Data? else {
      throw NativeError(code: "KEYCHAIN", message: "Falha ao assinar: \(error?.takeRetainedValue().localizedDescription ?? "?")")
    }
    return signature
  }

  private static func deleteKey(alias: String) {
    let query: [String: Any] = [kSecClass as String: kSecClassKey, kSecAttrApplicationTag as String: tag(alias)]
    SecItemDelete(query as CFDictionary)
  }

  // MARK: - Certificado / identidade

  static func storeCertificate(alias: String, der: Data) throws {
    guard let certificate = SecCertificateCreateWithData(nil, der as CFData) else {
      throw NativeError(code: "KEYCHAIN", message: "Certificado inválido.")
    }
    deleteCertificate(alias: alias)
    let attributes: [String: Any] = [
      kSecClass as String: kSecClassCertificate,
      kSecValueRef as String: certificate,
      kSecAttrLabel as String: alias,
      kSecAttrAccessible as String: accessible,
    ]
    let status = SecItemAdd(attributes as CFDictionary, nil)
    guard status == errSecSuccess else {
      throw NativeError(code: "KEYCHAIN", message: "Falha ao guardar certificado (\(status)).")
    }
  }

  static func certificateData(alias: String) -> Data? {
    guard privateKey(alias: alias) != nil else { return nil }
    let query: [String: Any] = [
      kSecClass as String: kSecClassCertificate,
      kSecAttrLabel as String: alias,
      kSecReturnData as String: true,
    ]
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess else { return nil }
    return item as? Data
  }

  /// Identidade (certificado + chave privada) para o TLS. O Keychain associa
  /// os dois pela chave pública; busca primeiro pelo rótulo e, se necessário,
  /// compara o certificado entre todas as identidades do app.
  static func identity(alias: String) throws -> SecIdentity {
    let byLabel: [String: Any] = [
      kSecClass as String: kSecClassIdentity,
      kSecAttrLabel as String: alias,
      kSecReturnRef as String: true,
    ]
    var item: CFTypeRef?
    if SecItemCopyMatching(byLabel as CFDictionary, &item) == errSecSuccess, let item {
      return (item as! SecIdentity)
    }
    guard let expected = certificateData(alias: alias) else {
      throw NativeError(code: "KEYCHAIN", message: "Identidade do cliente não encontrada.")
    }
    let all: [String: Any] = [
      kSecClass as String: kSecClassIdentity,
      kSecMatchLimit as String: kSecMatchLimitAll,
      kSecReturnRef as String: true,
    ]
    var items: CFTypeRef?
    if SecItemCopyMatching(all as CFDictionary, &items) == errSecSuccess, let list = items as? [SecIdentity] {
      for identity in list {
        var cert: SecCertificate?
        if SecIdentityCopyCertificate(identity, &cert) == errSecSuccess, let cert,
           SecCertificateCopyData(cert) as Data == expected {
          return identity
        }
      }
    }
    throw NativeError(code: "KEYCHAIN", message: "O Keychain não associou o certificado à chave.")
  }

  private static func deleteCertificate(alias: String) {
    let query: [String: Any] = [kSecClass as String: kSecClassCertificate, kSecAttrLabel as String: alias]
    SecItemDelete(query as CFDictionary)
  }

  static func deleteIdentity(alias: String) {
    deleteCertificate(alias: alias)
    deleteKey(alias: alias)
  }

  // MARK: - Segredos chave/valor

  static func secretGet(_ key: String) -> String? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: secretService,
      kSecAttrAccount as String: key,
      kSecReturnData as String: true,
    ]
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  static func secretSet(_ key: String, _ value: String) throws {
    secretRemove(key)
    let attributes: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: secretService,
      kSecAttrAccount as String: key,
      kSecValueData as String: Data(value.utf8),
      kSecAttrAccessible as String: accessible,
    ]
    let status = SecItemAdd(attributes as CFDictionary, nil)
    guard status == errSecSuccess else {
      throw NativeError(code: "KEYCHAIN", message: "Falha ao guardar segredo (\(status)).")
    }
  }

  static func secretRemove(_ key: String) {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: secretService,
      kSecAttrAccount as String: key,
    ]
    SecItemDelete(query as CFDictionary)
  }

  static func randomBytes(_ count: Int) throws -> Data {
    var data = Data(count: count)
    let status = data.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, count, $0.baseAddress!) }
    guard status == errSecSuccess else { throw NativeError(code: "RANDOM", message: "Falha no gerador aleatório.") }
    return data
  }
}
