import XCTest

/// What a person does: opens the page in Safari, follows the steps the page itself shows, opens Mizan from its icon, types a speed,
/// lets the tuner listen, locks the phone while the metronome plays, closes the app and comes back to it.
final class Install: XCTestCase {
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"), home = XCUIApplication(bundleIdentifier: "com.apple.springboard"), web = XCUIApplication(bundleIdentifier: "com.apple.webapp")
  let page = ProcessInfo.processInfo.environment["PAGE"] ?? "https://mobennaceur.github.io/Mizan/"
  var count = 0

  func shot(_ name: String) { count += 1; let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = String(format: "%02d-%@", count, name); a.lifetime = .keepAlways; add(a) }
  func say(_ s: String) { print("MIZAN \(s)") }
  /// A busy machine now and then does not give a picture of the screen. The picture is missing then; what was done and seen on the phone stands.
  override func record(_ issue: XCTIssue) { if issue.compactDescription.contains("Failed to get screenshot") { say("a picture of the screen did not come"); return }; super.record(issue) }
  func tree(_ app: XCUIApplication, _ name: String) { print("TREE \(name) >>>\n\(app.debugDescription)\n<<< TREE \(name)") }
  func rest(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  func within(_ seconds: Double, _ f: () -> Bool) -> Bool { let end = Date().addingTimeInterval(seconds); repeat { if f() { return true }; rest(0.4) } while Date() < end; return false }
  /// The first element with one of these names or identifiers that can be touched.
  func find(_ app: XCUIApplication, _ names: [String], _ seconds: Double = 8) -> XCUIElement? {
    var got: XCUIElement?
    _ = within(seconds) { for n in names { if let e = app.descendants(matching: .any).matching(NSPredicate(format: "identifier == %@ OR label == %@", n, n)).allElementsBoundByIndex.first(where: { $0.exists && $0.isHittable }) { got = e; return true } }; return false }
    return got
  }
  /// Where an element stands now, or nil. Asked this way, one that has just gone is no failure of its own: a page can be drawn anew at that very moment.
  func place(_ e: XCUIElement) -> CGRect? { guard let s = try? e.snapshot(), s.frame.width > 1, s.frame.height > 1 else { return nil }; return s.frame }
  /// Touches the middle of an element as soon as it stands on the screen. False when it does not come.
  @discardableResult func touch(_ app: XCUIApplication, _ e: XCUIElement, _ seconds: Double = 8) -> Bool {
    let all = app.frame; var f: CGRect?; _ = within(seconds) { if let r = place(e), all.contains(CGPoint(x: r.midX, y: r.midY)) { f = r; return true }; return false }
    guard let r = f else { return false }; if (try? e.snapshot()) != nil && e.isHittable { e.tap() } else { app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: r.midX, dy: r.midY)).tap() }; return true
  }
  /// Writes into a field. A simulated phone may take the keys of the Mac instead of showing its own keyboard, so it is the field that says whether the letters came.
  /// On a slow machine the field takes the touch some seconds later, and letters typed before that are an error of the test.
  func ready(_ app: XCUIApplication, _ e: XCUIElement) -> Bool { let k = "hasKeyboardFocus"; return app.keyboards.firstMatch.exists || (e.responds(to: NSSelectorFromString(k)) && (e.value(forKey: k) as? Bool) == true) }
  func write(_ app: XCUIApplication, _ e: XCUIElement, _ text: String) -> Bool { for k in 0..<4 { guard touch(app, e) else { continue }; rest(1.5); guard within(k < 3 ? 15 : 2, { ready(app, e) }) else { continue }; app.typeText(text); rest(0.8); if let v = (try? e.snapshot())?.value as? String, !v.isEmpty { return true } }; return false }
  /// The words between « » in the steps on the page: what the person is told to look for.
  func quoted() -> [String] {
    let all = safari.webViews.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " "), r = try! NSRegularExpression(pattern: "«\\s*([^«»]+?)\\s*»")
    return r.matches(in: all, range: NSRange(all.startIndex..., in: all)).map { String(all[Range($0.range(at: 1), in: all)!]) }
  }
  /// The three dots beside the address. Their name changes with the language, so they are known by their place: the last round button at the bottom.
  func dots() -> XCUICoordinate? {
    var got: [CGRect] = [], low: [String] = []; let h = safari.frame.height
    func walk(_ e: XCUIElementSnapshot) { if e.elementType == .button, e.frame.midY > h - 100, e.frame.midY < h - 20 { low.append("\(e.identifier)|\(e.label) \(Int(e.frame.minX)),\(Int(e.frame.minY)) \(Int(e.frame.width))x\(Int(e.frame.height))"); if e.frame.width > 38, e.frame.width < 66, e.frame.height > 38, e.frame.height < 66 { got.append(e.frame) } }; e.children.forEach(walk) }
    _ = within(20) { got = []; low = []; if let s = try? safari.snapshot() { walk(s) }; return !got.isEmpty }; if got.isEmpty { say("the buttons at the bottom of Safari: " + low.joined(separator: " ; ")) }; got.sort { $0.minX < $1.minX }
    guard let f = ProcessInfo.processInfo.environment["TAG"] == "ar" ? got.first : got.last else { return nil }
    return safari.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: f.midX, dy: f.midY))
  }
  func openIcon() -> Bool { let i = home.icons["ميزان"].firstMatch; for k in 0..<6 { XCUIDevice.shared.press(.home); rest(1.5); if k > 1 { home.swipeLeft(); rest(1.5) }; if i.exists && i.isHittable { i.tap(); return true } }; tree(home, "no-icon"); return false }
  /// Touches a button of the page until what it leads to is there.
  func reach(_ app: XCUIApplication, _ button: String, _ goal: XCUIElement) -> Bool { for _ in 0..<5 { touch(app, app.webViews.buttons[button].firstMatch, 6); if goal.waitForExistence(timeout: 8) { return true }; if app == safari { closeTip() } else { notNow(app) } }; return goal.exists }
  /// Touches a part of the page until what it leads to is there. This machine loses a touch now and then, on its own number pad too, and the phone's question about the password swallows one when it comes up under the finger. A person touches again. That it was needed is written down.
  func lead(_ app: XCUIApplication, _ from: XCUIElement, _ goal: XCUIElement, _ seconds: Double) -> Bool {
    for k in 1...4 { if from.exists { touch(app, from, 6) }; if come(app, goal, seconds / 4) { if k > 1 { say("a touch was given \(k) times before it was taken") }; return true } }; return goal.exists
  }
  /// Follows the steps up to the last button. On a busy machine Safari sometimes opens its own sheets empty: it is then closed, and the steps are followed once more.
  func follow(_ words: [String], _ tag: String, _ hash: String) -> XCUIElement? {
    guard words.count >= 3 else { XCTFail("\(tag): the page shows no steps, only \(words)"); return nil }
    for k in 0..<3 {
      let (add, why) = steps(words, tag); if let add { say("\(tag): the phone has the words of the steps: \(words.prefix(3).joined(separator: ", "))"); return add }
      tree(safari, "stopped-\(tag)-\(k)"); shot("\(tag)-stopped-\(k)"); if k == 2 { XCTFail("\(tag): \(why)"); return nil }
      say("\(tag): \(why). Safari is closed and opened once more"); safari.terminate(); rest(3); open(hash)
      guard safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 120) else { XCTFail("\(tag): the page does not open again"); return nil }; rest(2); closeTip()
    }
    return nil
  }
  func steps(_ words: [String], _ tag: String) -> (XCUIElement?, String) {
    guard let d = dots() else { return (nil, "no three dots") }
    d.tap(); rest(1.5); shot(tag + "-dots"); let share = safari.buttons[words[0]].firstMatch; guard share.waitForExistence(timeout: 10) else { return (nil, "no «\(words[0])» in the menu") }; share.tap()
    rest(4); shot(tag + "-share"); let row = safari.cells[words[1]].firstMatch; _ = row.waitForExistence(timeout: 45)
    for _ in 0..<8 where !(row.exists && row.isHittable) { safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8)).press(forDuration: 0.05, thenDragTo: safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.25))); rest(1.5) }
    shot(tag + "-list"); guard row.exists && row.isHittable else { return (nil, "no «\(words[1])» in the list") }; row.tap() // the sheet belongs to another process: only its own way of touching finds the right row
    let add = safari.buttons[words[2]].firstMatch; guard within(90, { add.exists && add.isEnabled }) else { return (nil, "no «\(words[2])»") }
    rest(1); shot(tag + "-add"); return (add, "")
  }
  func open(_ hash: String) { safari.launch(); safari.open(URL(string: page + hash)!) }
  func closeTip() { if let x = find(safari, ["xmark.circle.fill"], 4) { x.tap(); rest(1) } }

  /// Only in the trial: what enlarges a page of the installed copy, and what two fingers do on the notes.
  func testSize() throws {
    continueAfterFailure = true; let f = DateFormatter(); f.dateFormat = "HH:mm:ss"; f.timeZone = TimeZone(identifier: "UTC"); func tell(_ s: String) { say(f.string(from: Date()) + " " + s) }
    open(""); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 150), "the steps are not on the first page"); rest(2); closeTip(); let words = quoted()
    guard let add = follow(words, "en", "") else { return }; add.tap(); rest(6)
    guard openIcon() else { shot("no-icon"); XCTFail("no icon on the Home Screen"); return }
    XCTAssertTrue(web.webViews.staticTexts["أنشئ حسابك"].waitForExistence(timeout: 90), "the installed copy did not open at its entrance"); rest(2); account(web); notNow(web, 15)
    let page = web.webViews.firstMatch, bar = web.webViews.buttons["المكتبة"].firstMatch, arrow = web.webViews.buttons["رجوع"].firstMatch
    func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { web.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
    func box(_ e: XCUIElement) -> String { guard let r = place(e) else { return "gone" }; return "\(Int(r.minX)),\(Int(r.minY)) \(Int(r.width))x\(Int(r.height))" }
    func look(_ what: String) { rest(2.5); notNow(web); tell("SIZE \(what): bar \(box(bar)), arrow \(box(arrow))"); shot(what.replacingOccurrences(of: " ", with: "-")) }
    func small() { page.pinch(withScale: 0.3, velocity: -3); rest(2.5); tell("SIZE two fingers together: bar \(box(bar)), arrow \(box(arrow))") }
    func notes() { let e = web.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "80")).firstMatch; tell("NOTES \(box(e))") }
    look("home at first"); at(0.55, 0.19).doubleTap(); look("home two touches on words"); small()
    page.pinch(withScale: 2, velocity: 2); look("home two fingers apart"); small()
    _ = reach(web, "المترونوم", field(web)); look("metronome at first"); at(0.75, 0.115).doubleTap(); look("metronome two touches on its name"); small(); arrow.doubleTap(); look("two touches on the arrow"); small(); _ = reach(web, "الرئيسية", web.webViews.buttons["المترونوم"].firstMatch)
    _ = reach(web, "المترونوم", field(web)); tell("a finger drawn up from a tile"); at(0.5, 0.78).press(forDuration: 0.05, thenDragTo: at(0.5, 0.35)); rest(2); tell("a finger drawn down"); at(0.5, 0.45).press(forDuration: 0.05, thenDragTo: at(0.5, 0.85)); rest(2); tell("a quick finger, three times"); for _ in 0..<3 { web.swipeUp(velocity: .fast); rest(1); web.swipeDown(velocity: .fast); rest(1) }
    touch(web, field(web), 10); rest(3); look("metronome its number touched"); if let d = find(web, ["Done", "selected", "checkmark"], 4) { touch(web, d, 2) }; rest(1); small()
    _ = reach(web, "الرئيسية", web.webViews.buttons["المترونوم"].firstMatch); let long = with(web, "طويلة"), start = with(web, "ابدأ التدريب"), play = web.webViews.buttons["تشغيل"].firstMatch; guard reach(web, "المكتبة", long), lead(web, long, start, 120), lead(web, start, play, 120) else { shot("no-player"); XCTFail("the long piece does not open"); return }
    look("player at first"); tell("two fingers apart on the notes"); page.pinch(withScale: 1.5, velocity: 1); look("player two fingers apart on the notes"); tell("two fingers together on the notes"); page.pinch(withScale: 0.5, velocity: -1); look("player two fingers together on the notes")
    tell("one finger on the notes"); at(0.5, 0.6).press(forDuration: 0.05, thenDragTo: at(0.5, 0.3)); look("player one finger on the notes"); at(0.35, 0.45).doubleTap(); look("player two touches on the notes")
    touch(web, play, 8); rest(4); tell("two fingers while it plays"); page.pinch(withScale: 1.5, velocity: 1); look("player two fingers while it plays"); if let p = find(web, ["إيقاف مؤقت"], 6) { touch(web, p, 4) }; arrow.doubleTap(); look("player two touches on the arrow"); small(); tell("the end")
  }

  /// Only in the trial: Safari itself. Two fingers enlarge the page there, and the next page comes at its own size.
  func testTab() throws {
    continueAfterFailure = true; let f = DateFormatter(); f.dateFormat = "HH:mm:ss"; f.timeZone = TimeZone(identifier: "UTC"); func tell(_ s: String) { say(f.string(from: Date()) + " " + s) }
    open(""); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 150), "the steps are not on the first page"); rest(2); closeTip()
    let page = safari.webViews.firstMatch, bar = safari.webViews.buttons["المكتبة"].firstMatch, arrow = safari.webViews.buttons["رجوع"].firstMatch
    func box(_ e: XCUIElement) -> String { guard let r = place(e) else { return "gone" }; return "\(Int(r.minX)),\(Int(r.minY)) \(Int(r.width))x\(Int(r.height))" }
    func look(_ what: String) { rest(2.5); notNow(safari); tell("SIZE \(what): bar \(box(bar)), arrow \(box(arrow))"); shot(what.replacingOccurrences(of: " ", with: "-")) }
    guard lead(safari, with(safari, "أكمل داخل المتصفح"), safari.webViews.staticTexts["أنشئ حسابك"].firstMatch, 200) else { shot("no-entrance"); XCTFail("no entrance in the browser"); return }
    account(safari); notNow(safari, 15); look("tab home at first")
    safari.coordinate(withNormalizedOffset: CGVector(dx: 0.55, dy: 0.25)).doubleTap(); look("tab two touches on words")
    for k in 1...2 { page.pinch(withScale: 2, velocity: 2); look("tab two fingers apart \(k)"); rest(14); look("tab the next page \(k)") }; tell("the end")
  }

  /// Only in the trial: two fingers on the notes of the installed copy. The page opens the long piece by itself, so that the phone does not have to read four pages out first.
  func testNotes() throws {
    continueAfterFailure = true; let f = DateFormatter(); f.dateFormat = "HH:mm:ss"; f.timeZone = TimeZone(identifier: "UTC"); func tell(_ s: String) { say(f.string(from: Date()) + " " + s) }
    open(""); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 200), "the steps are not on the first page"); rest(2); closeTip(); let words = quoted()
    guard let add = follow(words, "en", "") else { return }; add.tap(); rest(6); guard openIcon() else { shot("no-icon"); XCTFail("no icon on the Home Screen"); return }
    XCTAssertTrue(web.webViews.staticTexts["أنشئ حسابك"].waitForExistence(timeout: 240), "the installed copy did not open at its entrance"); rest(2); account(web); notNow(web, 10)
    let page = web.webViews.firstMatch, bar = web.webViews.buttons["المكتبة"].firstMatch, arrow = web.webViews.buttons["رجوع"].firstMatch, play = web.webViews.buttons["تشغيل"].firstMatch
    func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { web.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
    func box(_ e: XCUIElement) -> String { guard let r = place(e) else { return "gone" }; return "\(Int(r.minX)),\(Int(r.minY)) \(Int(r.width))x\(Int(r.height))" }
    func look(_ what: String) { rest(2.5); notNow(web); tell("SIZE \(what): bar \(box(bar)), arrow \(box(arrow))"); shot(what.replacingOccurrences(of: " ", with: "-")) }
    guard come(web, play, 400) else { shot("no-player"); XCTFail("the long piece does not open"); return }; rest(3)
    look("player at first"); tell("two fingers apart on the notes"); page.pinch(withScale: 1.5, velocity: 1); look("player two fingers apart on the notes"); tell("two fingers together on the notes"); page.pinch(withScale: 0.5, velocity: -1); look("player two fingers together on the notes")
    tell("one finger on the notes"); at(0.5, 0.6).press(forDuration: 0.05, thenDragTo: at(0.5, 0.3)); look("player one finger on the notes"); at(0.35, 0.45).doubleTap(); look("player two touches on the notes")
    tell("it plays"); touch(web, play, 20); rest(5); page.pinch(withScale: 1.5, velocity: 1); look("player two fingers while it plays"); if let p = find(web, ["إيقاف مؤقت"], 10) { touch(web, p, 4) }; arrow.doubleTap(); rest(3); look("player two touches on the arrow"); tell("the end")
  }

  /// Only in the trial: two fingers on the notes of the installed copy, on a machine that is too slow to read a page out to the test. The page makes its account and opens the long piece by itself;
  /// the test only touches the screen, and the page writes down what became of the notes and of its own size.
  func testBlind() throws {
    continueAfterFailure = true; let f = DateFormatter(); f.dateFormat = "HH:mm:ss"; f.timeZone = TimeZone(identifier: "UTC"); func tell(_ s: String) { say(f.string(from: Date()) + " " + s) }
    open(""); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 240), "the steps are not on the first page"); rest(2); closeTip(); let words = quoted()
    guard let add = follow(words, "en", "") else { return }; add.tap(); rest(8); guard openIcon() else { shot("no-icon"); XCTFail("no icon on the Home Screen"); return }
    func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { web.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
    tell("the page is left to itself"); rest(100); shot("after-100"); if let b = find(home, ["Not Now"], 2) ?? find(web, ["Not Now"], 2) { b.tap() }; rest(80); shot("notes-at-first")
    tell("two fingers apart"); web.pinch(withScale: 1.5, velocity: 1); rest(6); shot("notes-two-fingers-apart"); tell("two fingers together"); web.pinch(withScale: 0.5, velocity: -1); rest(6); shot("notes-two-fingers-together")
    tell("one finger"); at(0.5, 0.6).press(forDuration: 0.05, thenDragTo: at(0.5, 0.35)); rest(4); shot("notes-one-finger"); tell("two quick touches"); at(0.35, 0.45).doubleTap(); rest(4); shot("notes-two-touches")
    tell("two quick touches on the arrow"); at(0.92, 0.075).doubleTap(); rest(5); shot("after-the-arrow"); tell("the end")
  }

  func testInstall() throws {
    continueAfterFailure = true
    open(""); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 150), "the steps are not on the first page"); rest(2); closeTip(); shot("safari"); let words = quoted()
    guard let add = follow(words, "en", "") else { return }; add.tap(); rest(6); shot("icon")
    guard openIcon() else { shot("no-icon"); XCTFail("no icon on the Home Screen"); return }
    XCTAssertTrue(web.webViews.staticTexts["أنشئ حسابك"].waitForExistence(timeout: 90), "the installed copy did not open at its entrance"); rest(2); shot("installed"); account(web); rest(2); shot("home"); XCTAssertFalse(web.webViews.staticTexts["ثبّت ميزان أولاً"].exists, "the installed copy still asks to be installed"); say("opened from its icon, frame \(web.webViews.firstMatch.frame)")
    notNow(web, 12); leave(web)
    // the number pad
    XCTAssertTrue(reach(web, "المترونوم", field(web)), "the metronome does not open"); notNow(web, 12); let was = speed(web); say("in the installed copy the speed was \(was)"); type(web, "100"); shot("metronome"); XCTAssertEqual(speed(web), "100", "the typed speed"); XCTAssertTrue(reach(web, "تشغيل", web.webViews.buttons["إيقاف"].firstMatch), "the metronome does not start"); rest(2); XCTAssertTrue(reach(web, "إيقاف", web.webViews.buttons["تشغيل"].firstMatch), "the metronome does not stop"); say("the metronome starts and stops")
    // sound behind the lock
    if let b = find(web, ["شغّله في الخلفية"], 4) ?? { web.swipeUp(); return find(web, ["شغّله في الخلفية"], 4) }() { touch(web, b, 3); rest(6); shot("behind"); let lock = NSSelectorFromString("pressLockButton"); if XCUIDevice.shared.responds(to: lock) { XCUIDevice.shared.perform(lock); rest(6); XCUIDevice.shared.perform(lock); rest(2); shot("locked"); tree(home, "locked"); XCUIDevice.shared.press(.home); rest(1); home.swipeUp(); rest(2) }; web.activate(); rest(2); shot("unlocked") } else { say("no button for the background") }
    // the microphone
    web.terminate(); XCTAssertTrue(openIcon(), "the icon cannot be touched"); XCTAssertTrue(web.webViews.buttons["الموالف"].waitForExistence(timeout: 60), "it does not open a second time"); XCTAssertTrue(reach(web, "المترونوم", field(web)), "the metronome does not open again"); rest(1); XCTAssertEqual(speed(web), "100", "the speed after closing"); say("after closing and opening the speed is \(speed(web))")
    _ = reach(web, "رجوع", web.webViews.buttons["الموالف"]); XCTAssertTrue(reach(web, "الموالف", web.webViews.buttons["شغّل الموالف"]), "the tuner does not open"); rest(1); touch(web, web.webViews.buttons["شغّل الموالف"].firstMatch)
    for k in 0..<4 { let ask = find(home, ["Allow", "OK"], 3) ?? find(web, ["Allow", "OK"], 2); if let ask { shot("microphone-\(k)"); if place(ask) != nil { ask.tap() }; rest(1.5) } else { break } }
    rest(4); shot("tuner"); let on = web.webViews.buttons.matching(NSPredicate(format: "label CONTAINS %@", "أوقف")).firstMatch.exists; say(on ? "the tuner listens" : "the tuner: " + web.webViews.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " | "))
  }
  /// The way out, with real touches: the arrow of a page that is scrolled down, two touches in a row (the phone answers late, and only once for two steps back), and the phone's own sheet for a file, after which the app is still there.
  func leave(_ app: XCUIApplication) {
    let w = app.webViews, arrow = w.buttons["رجوع"].firstMatch, play = w.buttons["تشغيل"].firstMatch, library = with(app, "أضف مقطوعة"), bar = w.buttons["المكتبة"].firstMatch, first = place(bar); func free() -> Bool { arrow.exists && arrow.isHittable }
    // two quick touches, or two fingers drawn apart, once made the page larger than the screen: the arrow and the bar lay outside it, on every page that followed
    func keeps(_ what: String) {
      rest(2.5); notNow(app); guard let a = first, let b = place(bar) else { say("the bar at the bottom is not read out after \(what)"); return }
      if abs(a.midX - b.midX) < 4, abs(a.midY - b.midY) < 4, abs(a.width - b.width) < 4 { say("the page keeps its size after \(what)") } else { shot("leave-size"); XCTFail("after \(what) the page is larger than the screen: the bar went from \(a) to \(b)"); w.firstMatch.pinch(withScale: 0.3, velocity: -3); rest(2) }
    }
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.55, dy: 0.19)).doubleTap(); keeps("two quick touches on words"); w.firstMatch.pinch(withScale: 2, velocity: 2); keeps("two fingers drawn apart")
    // on this machine the phone can take more than half a minute to read a new page out to the test, long after a person sees it; and a step that is missed must not stand in the way of the next ones
    func missed(_ why: String) { XCTFail(why + ": " + texts(app)); shot("leave-missed"); app.terminate(); _ = openIcon(); _ = come(app, w.buttons["الموالف"].firstMatch, 90) }
    guard reach(app, "المكتبة", with(app, "أضف أول مقطوعة")) else { missed("the library does not open"); return }; let write = with(app, "اكتبها نوتة نوتة"); guard lead(app, with(app, "أضف أول مقطوعة"), write, 120) else { missed("the ways to add a piece do not open"); return }
    let hear = with(app, "اسمعها"); guard lead(app, write, hear, 160) else { missed("a new piece does not open"); return }; rest(1); guard lead(app, hear, play, 120) else { missed("the player does not open"); return }
    rest(1); app.swipeUp(); rest(1); shot("leave-scrolled"); XCTAssertTrue(within(40, free), "the arrow is out of reach in the player"); arrow.tap(); XCTAssertTrue(come(app, hear, 90), "the arrow does not lead out of the player: " + texts(app)); rest(1)
    _ = lead(app, hear, play, 120); rest(1); if within(40, free) { arrow.doubleTap() }; _ = within(60) { !play.exists }; rest(3); shot("leave-two-touches"); XCTAssertFalse(play.exists, "two quick touches lead back into the page that was left: " + texts(app))
    let once = !library.exists && hear.exists; if once { arrow.tap() }; XCTAssertTrue(come(app, library, 60), "the library is not reached after two quick touches: " + texts(app)); if library.exists { say(once ? "the phone took two quick touches on the arrow for one: one page back, and the next touch another" : "two quick touches on the arrow lead two pages back, and stay there"); keeps("two quick touches on the arrow") }
    let start = with(app, "ابدأ التدريب"), more = w.buttons["خيارات"].firstMatch, midi = with(app, "صدّر ملف MIDI"); guard lead(app, with(app, "مقطوعة جديدة"), start, 120) else { missed("the card does not open"); return }; _ = lead(app, start, play, 120); rest(2); guard lead(app, more, midi, 100) else { missed("no menu in the player"); return }; touch(app, midi, 6); rest(6); shot("leave-file")
    for _ in 0..<4 where !free() { let x = find(app, ["Close", "header.closeButton", "xmark"], 2); if let x { x.tap() } else { app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.62)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98))) }; rest(2) }
    shot("leave-after-file"); XCTAssertTrue(within(60, free), "after a file was given the app does not come back: " + texts(app)); if free() { say("the phone's sheet for a file closes, and the app is where it was") }
    for _ in 0..<6 where free() { arrow.tap(); rest(1.5) }; XCTAssertTrue(reach(app, "الرئيسية", w.buttons["الموالف"].firstMatch), "the way home is lost: " + texts(app))
  }
  /// The entrance: a name, a login and a password, the recovery code, then the first page.
  /// A part of the page whose name holds these words; names of rows carry their second line too.
  func with(_ app: XCUIApplication, _ words: String) -> XCUIElement { app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND (elementType == %d OR elementType == %d OR elementType == %d)", words, XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.switch.rawValue, XCUIElement.ElementType.link.rawValue)).firstMatch }
  func texts(_ app: XCUIApplication) -> String { String(app.webViews.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " | ").prefix(700)) }
  func account(_ app: XCUIApplication) {
    let w = app.webViews; for (f, v) in [(w.textFields["اسمك"].firstMatch, "Sami"), (w.textFields["البريد أو اسم مستخدم"].firstMatch, "sami"), (w.secureTextFields["كلمة المرور"].firstMatch, "oud-2026-test")] { guard f.waitForExistence(timeout: 20), write(app, f, v) else { tree(app, "no-field"); shot("no-field"); XCTFail("a field of the entrance is missing"); return } }
    if let d = find(app, ["Done", "selected", "checkmark"], 3) { touch(app, d, 2); rest(1) }; shot("account"); for _ in 0..<3 where !w.staticTexts["احفظ رمز الاستعادة"].exists { touch(app, w.buttons["أنشئ الحساب"].firstMatch, 4); _ = come(app, w.staticTexts["احفظ رمز الاستعادة"], 110) }
    guard w.staticTexts["احفظ رمز الاستعادة"].exists else { tree(app, "no-code"); shot("no-code"); XCTFail("no recovery code after the form"); return }; shot("code"); let kept = with(app, "حفظته في مكان آمن"); if !touch(app, kept, 8) { say("no switch for the code: " + texts(app)) }; rest(1); shot("code-kept")
    for _ in 0..<4 where !w.buttons["ابدأ"].firstMatch.exists { touch(app, w.buttons["تابع"].firstMatch, 4); _ = come(app, w.buttons["ابدأ"].firstMatch, 12) }; shot("about"); touch(app, w.buttons["ابدأ"].firstMatch, 4)
    let first = come(app, with(app, "أضف أول مقطوعة"), 90); shot("after-entrance"); XCTAssertTrue(first, "the first page does not open after the entrance: " + texts(app)); if first { say("an account was made in the installed copy, and the first page is open") }
  }
  /// After an account is made the phone asks, some seconds later, whether it should keep the password. Its question covers the whole page.
  /// On a slow machine it comes much later than twelve seconds, so it is also looked for wherever a part of the page is missed.
  @discardableResult func notNow(_ app: XCUIApplication) -> Bool { for a in [app, home] { let b = a.buttons["Not Now"].firstMatch; if b.exists && b.isHittable { b.tap(); rest(1.5); return true } }; return false }
  func notNow(_ app: XCUIApplication, _ seconds: Double) { _ = within(seconds) { notNow(app) } }
  /// Waits for a part of the page. The phone asks late, and over any page, whether it should keep the password: the question is answered, and the wait goes on.
  func come(_ app: XCUIApplication, _ e: XCUIElement, _ seconds: Double) -> Bool { within(seconds) { if e.exists { return true }; notNow(app); return false } }
  func field(_ app: XCUIApplication) -> XCUIElement { app.webViews.textFields["السرعة"].firstMatch }
  /// The page is drawn anew when it opens; its field is asked for its value only once it stands there.
  func speed(_ app: XCUIApplication) -> String { var v: String?; _ = within(40) { if let s = try? field(app).snapshot() { v = s.value as? String ?? ""; return true }; notNow(app); return false }; if v == nil { tree(app, "no-speed"); shot("no-speed"); XCTFail("the field with the speed is gone: " + texts(app)) }; return v ?? "" }
  func type(_ app: XCUIApplication, _ s: String) {
    _ = within(30) { if place(field(app)) != nil { return true }; notNow(app); return false }; guard touch(app, field(app), 15) else { return }; rest(2); if notNow(app) { touch(app, field(app), 15); rest(1) }; if s == "100" { shot("keypad") }
    for k in 1...4 {
      for c in s { if !touch(app, app.keys[String(c)], 3) { app.typeText(String(c)) }; rest(0.3) }; rest(0.6)
      let got = (try? field(app).snapshot())?.value as? String ?? ""; if got == s || k == 4 { break }
      say("the number pad gave «\(got)» for «\(s)», so it is written again"); for _ in 0..<5 { if !touch(app, app.keys["Delete"].firstMatch, 2) { app.typeText(XCUIKeyboardKey.delete.rawValue) } }
    }
    if let d = find(app, ["Done", "selected", "checkmark"], 4) { touch(app, d, 2) } else { tree(app, "keyboard"); touch(app, app.webViews.staticTexts["المترونوم"].firstMatch, 3) }; rest(1)
  }

  /// The steps name the phone's own words, so they are read against the menus of the same phone in another language.
  func testWords() throws {
    let tag = ProcessInfo.processInfo.environment["TAG"] ?? "xx"
    open("?words"); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 150), "the steps are not on the first page"); rest(2); closeTip(); shot(tag + "-steps"); _ = follow(quoted(), tag, "?words")
  }
}
