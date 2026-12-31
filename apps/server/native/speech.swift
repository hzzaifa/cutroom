// Prints the words in a sound file with their times, as JSON. The Mac recognises them by itself.
// Usage: speech <file.wav> <language, such as en-US>
import AVFoundation
import Foundation
import Speech

struct Word: Encodable {
  let t: Double
  let end: Double
  let word: String
}

struct Failure: Error, CustomStringConvertible {
  let description: String
}

@available(macOS 26, *)
func recognise(_ file: AVAudioFile, _ wanted: Locale) async throws -> [Word] {
  let isInstalled = { (locales: [Locale], locale: Locale?) in
    locales.contains { $0.identifier(.bcp47) == locale?.identifier(.bcp47) }
  }
  // Dictation gives the exact times. The other one is only for Macs that don't have it.
  let dictation = await DictationTranscriber.supportedLocale(equivalentTo: wanted)
  if let locale = dictation, isInstalled(await DictationTranscriber.installedLocales, locale) {
    let transcriber = DictationTranscriber(
      locale: locale, contentHints: [], transcriptionOptions: [.punctuation], reportingOptions: [],
      attributeOptions: [.audioTimeRange])
    return try await analyse(file, transcriber, locale) {
      try await transcriber.results.reduce(into: []) { $0 += words(in: $1.text) }
    }
  }
  let general = await SpeechTranscriber.supportedLocale(equivalentTo: wanted)
  if let locale = general, isInstalled(await SpeechTranscriber.installedLocales, locale) {
    let transcriber = SpeechTranscriber(
      locale: locale, transcriptionOptions: [], reportingOptions: [],
      attributeOptions: [.audioTimeRange])
    return try await analyse(file, transcriber, locale) {
      try await transcriber.results.reduce(into: []) { $0 += words(in: $1.text) }
    }
  }
  throw Failure(
    description:
      "This Mac can't recognise \(wanted.identifier) yet. Add the language in System Settings > Keyboard > Dictation."
  )
}

@available(macOS 26, *)
func analyse(
  _ file: AVAudioFile, _ module: any SpeechModule, _ locale: Locale,
  collect: @escaping @Sendable () async throws -> [Word]
) async throws -> [Word] {
  if await AssetInventory.status(forModules: [module]) != .installed {
    _ = try await AssetInventory.reserve(locale: locale)
  }
  let analyzer = SpeechAnalyzer(modules: [module])
  let collecting = Task { try await collect() }
  if let last = try await analyzer.analyzeSequence(from: file) {
    try await analyzer.finalizeAndFinish(through: last)
  } else {
    await analyzer.cancelAndFinishNow()
  }
  return try await collecting.value
}

@available(macOS 26, *)
func words(in text: AttributedString) -> [Word] {
  text.runs.compactMap { run in
    guard let range = run.audioTimeRange else { return nil }
    let word = String(text[run.range].characters).trimmingCharacters(in: .whitespacesAndNewlines)
    return word.isEmpty ? nil : Word(t: range.start.seconds, end: range.end.seconds, word: word)
  }
}

@main struct Main {
  static func main() async {
    do {
      guard #available(macOS 26, *) else {
        throw Failure(description: "Recognising speech needs macOS 26.")
      }
      let arguments = CommandLine.arguments
      let file = try AVAudioFile(forReading: URL(fileURLWithPath: arguments[1]))
      let found = try await recognise(file, Locale(identifier: arguments[2]))
      FileHandle.standardOutput.write(try JSONEncoder().encode(found))
    } catch {
      FileHandle.standardError.write(Data("\(error)".utf8))
      exit(1)
    }
  }
}
