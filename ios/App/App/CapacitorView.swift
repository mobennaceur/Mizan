import AVFoundation
import Capacitor
import SwiftUI

/// Sound rules of the phone for the web part of the app.
/// play: heard even when the silent switch is on, and goes on with the screen locked.
/// measure: the microphone without the voice processing that bends pitches, for the tuner and for recordings.
@objc(AudioModePlugin)
public class AudioModePlugin: CAPInstancePlugin, CAPBridgedPlugin {
    public let identifier = "AudioModePlugin"
    public let jsName = "AudioMode"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)
    ]

    static func apply(_ mode: String) throws {
        let session = AVAudioSession.sharedInstance()
        if mode == "measure" {
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetoothA2DP])
        } else {
            try session.setCategory(.playback, mode: .default, options: [])
        }
        try session.setActive(true)
    }

    @objc func set(_ call: CAPPluginCall) {
        do {
            try AudioModePlugin.apply(call.getString("mode") ?? "play")
            call.resolve()
        } catch {
            call.reject("audio session", nil, error)
        }
    }
}

final class MizanViewController: CAPBridgeViewController {
    private var watcher: NSObjectProtocol?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AudioModePlugin())
        // After a phone call the session is given back, otherwise the app would stay silent.
        watcher = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
        ) { note in
            guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
            try? AVAudioSession.sharedInstance().setActive(true)
        }
    }

    deinit {
        if let watcher { NotificationCenter.default.removeObserver(watcher) }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MizanViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
