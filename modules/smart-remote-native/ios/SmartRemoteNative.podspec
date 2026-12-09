Pod::Spec.new do |s|
  s.name           = 'SmartRemoteNative'
  s.version        = '0.1.0'
  s.summary        = 'Smart Remote: TLS com certificado de cliente, Keychain e Bonjour'
  s.description    = 'Camada nativa iOS do Smart Remote (transporte TLS, identidade no Keychain e descoberta Bonjour).'
  s.license        = { :type => 'Proprietary' }
  s.author         = 'Smart Remote'
  s.homepage       = 'https://github.com/lucasfc26/RemoteControl'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,swift}"
end
