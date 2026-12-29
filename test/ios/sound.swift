// Lets the phone's own sound run for three seconds, without Mizan, and tells how many frames it asked for. run.sh starts it on the simulated phone when Mizan is silent.
// When this is silent as well, the sound of the machine stands still, and what was tried in that time says nothing about Mizan.
import AVFoundation

try? AVAudioSession.sharedInstance().setCategory(.ambient) // beside others: it stops nobody
let engine = AVAudioEngine()
var frames = 0
let quiet = AVAudioSourceNode { _, _, n, list in
  frames += Int(n)
  for b in UnsafeMutableAudioBufferListPointer(list) { memset(b.mData, 0, Int(b.mDataByteSize)) }
  return noErr
}
engine.attach(quiet)
engine.connect(quiet, to: engine.mainMixerNode, format: engine.mainMixerNode.outputFormat(forBus: 0))
let rate = engine.outputNode.outputFormat(forBus: 0).sampleRate
do { try engine.start() } catch { print("dead: it does not start, \(error.localizedDescription)"); exit(1) }
Thread.sleep(forTimeInterval: 3)
print("\(Double(frames) > rate ? "alive" : "dead"): \(frames) frames in 3 s, \(Int(rate)) in a second")
