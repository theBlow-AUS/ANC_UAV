Pod::Spec.new do |s|
  s.name = 'ANCUAVManualExtractor'
  s.version = '1.0.0'
  s.summary = 'On-device PDF text extraction for ANC UAV'
  s.description = 'Extracts embedded PDF text and recognizes scanned page text locally with Apple Vision.'
  s.license = { :type => 'MIT' }
  s.author = 'ANC UAV'
  s.homepage = 'https://docs.expo.dev/modules/'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :git => 'https://github.com/expo/expo.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
