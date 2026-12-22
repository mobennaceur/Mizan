import XCTest

/// What a person does: opens the page in Safari, follows the steps the page itself shows, opens Mizan from its icon, types a speed,
/// lets the tuner listen, locks the phone while the metronome plays, closes the app and comes back to it.
final class Install: XCTestCase {
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"), home = XCUIApplication(bundleIdentifier: "com.apple.springboard"), web = XCUIApplication(bundleIdentifier: "com.apple.webapp")
  let page = ProcessInfo.processInfo.environment["PAGE"] ?? "https://mobennaceur.github.io/Mizan/"
  var count = 0

  func shot(_ name: String) { count += 1; let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = String(format: "%02d-%@", count, name); a.lifetime = .keepAlways; add(a) }
  func say(_ s: String) { print("MIZAN \(s)") }
  func tree(_ app: XCUIApplication, _ name: String) { print("TREE \(name) >>>\n\(app.debugDescription)\n<<< TREE \(name)") }
  func rest(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  func within(_ seconds: Double, _ f: () -> Bool) -> Bool { let end = Date().addingTimeInterval(seconds); repeat { if f() { return true }; rest(0.4) } while Date() < end; return false }
  /// The first element with one of these names or identifiers that can be touched.
  func find(_ app: XCUIApplication, _ names: [String], _ seconds: Double = 8) -> XCUIElement? {
    var got: XCUIElement?
    _ = within(seconds) { for n in names { if let e = app.descendants(matching: .any).matching(NSPredicate(format: "identifier == %@ OR label == %@", n, n)).allElementsBoundByIndex.first(where: { $0.exists && $0.isHittable }) { got = e; return true } }; return false }
    return got
  }
  /// The words between « » in the steps on the page: what the person is told to look for.
  func quoted() -> [String] {
    let all = safari.webViews.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " "), r = try! NSRegularExpression(pattern: "«\\s*([^«»]+?)\\s*»")
    return r.matches(in: all, range: NSRange(all.startIndex..., in: all)).map { String(all[Range($0.range(at: 1), in: all)!]) }
  }
  /// The three dots beside the address. Their name changes with the language, so they are known by their place: the last round button at the bottom.
  func dots() -> XCUICoordinate? {
    var got: [CGRect] = []; let h = safari.frame.height
    func walk(_ e: XCUIElementSnapshot) { if e.elementType == .button, e.identifier.isEmpty, e.frame.midY > h - 90, e.frame.midY < h - 30, e.frame.width > 44, e.frame.width < 60 { got.append(e.frame) }; e.children.forEach(walk) }
    _ = within(20) { got = []; if let s = try? safari.snapshot() { walk(s) }; return !got.isEmpty }; got.sort { $0.minX < $1.minX }
    guard let f = ProcessInfo.processInfo.environment["TAG"] == "ar" ? got.first : got.last else { return nil }
    return safari.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: f.midX, dy: f.midY))
  }
  func openIcon() -> Bool { let i = home.icons["ميزان"].firstMatch; for k in 0..<6 { XCUIDevice.shared.press(.home); rest(1.5); if k > 1 { home.swipeLeft(); rest(1.5) }; if i.exists && i.isHittable { i.tap(); return true } }; tree(home, "no-icon"); return false }
  /// Touches a button of the page until what it leads to is there.
  func reach(_ app: XCUIApplication, _ button: String, _ goal: XCUIElement) -> Bool { for _ in 0..<4 { let b = app.webViews.buttons[button].firstMatch; if b.exists { b.tap() }; if goal.waitForExistence(timeout: 5) { return true }; if app == safari { closeTip() } }; return goal.exists }
  /// Follows the steps up to the last button.
  func follow(_ words: [String], _ tag: String, again: String? = nil) -> XCUIElement? {
    guard words.count >= 3 else { XCTFail("\(tag): the page shows no steps, only \(words)"); return nil }
    guard let d = dots() else { tree(safari, "no-dots-" + tag); XCTFail("\(tag): no three dots"); return nil }
    d.tap(); rest(1.5); shot(tag + "-dots"); let share = safari.buttons[words[0]].firstMatch; guard share.waitForExistence(timeout: 8) else { tree(safari, "no-share-" + tag); XCTFail("\(tag): no «\(words[0])» in the menu"); return nil }
    share.tap(); rest(4); shot(tag + "-share"); let row = safari.cells[words[1]].firstMatch
    for _ in 0..<8 where !(row.exists && row.isHittable) { safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8)).press(forDuration: 0.05, thenDragTo: safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.25))); rest(1.5) }
    shot(tag + "-list"); guard row.exists && row.isHittable else { tree(safari, "no-home-" + tag); XCTFail("\(tag): no «\(words[1])» in the list"); return nil }
    row.tap(); let add = safari.buttons[words[2]].firstMatch; guard within(90, { add.exists && add.isEnabled }) else {
      tree(safari, "no-add-" + tag); shot(tag + "-no-add"); guard let hash = again else { XCTFail("\(tag): no «\(words[2])»"); return nil }
      say("\(tag): Safari left its sheet empty; closed and opened once more"); safari.terminate(); open(hash); guard safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 90) else { XCTFail("\(tag): the page does not open again"); return nil }; rest(2); closeTip(); return follow(words, tag)
    }
    rest(1); shot(tag + "-add"); say("\(tag): the phone has the words of the steps: \(words.prefix(3).joined(separator: ", "))"); return add
  }
  func open(_ hash: String) { safari.launch(); safari.open(URL(string: page + hash)!) }
  func closeTip() { if let x = find(safari, ["xmark.circle.fill"], 4) { x.tap(); rest(1) } }

  func testInstall() throws {
    continueAfterFailure = true
    open(""); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 150), "the steps are not on the first page"); rest(2); closeTip(); shot("safari"); let words = quoted()
    guard let add = follow(words, "en", again: "") else { return }; add.tap(); rest(4)
    let icon = home.icons["ميزان"]; if !icon.waitForExistence(timeout: 6) { XCUIDevice.shared.press(.home); rest(2); home.swipeLeft(); rest(1) }
    guard icon.waitForExistence(timeout: 8) else { shot("no-icon"); XCTFail("no icon on the Home Screen"); return }
    shot("icon"); icon.tap(); XCTAssertTrue(web.webViews.staticTexts["أنشئ حسابك"].waitForExistence(timeout: 60), "the installed copy did not open at its entrance"); rest(2); shot("installed"); account(web); rest(2); shot("home"); XCTAssertFalse(web.webViews.staticTexts["ثبّت ميزان أولاً"].exists, "the installed copy still asks to be installed"); say("opened from its icon, frame \(web.webViews.firstMatch.frame)")
    // the number pad
    XCTAssertTrue(reach(web, "المترونوم", field(web)), "the metronome does not open"); rest(1); let was = speed(web); say("in the installed copy the speed was \(was)"); type(web, "100"); shot("metronome"); XCTAssertEqual(speed(web), "100", "the typed speed"); web.webViews.buttons["تشغيل"].firstMatch.tap(); XCTAssertTrue(web.webViews.buttons["إيقاف"].waitForExistence(timeout: 6), "the metronome does not start"); rest(2); web.webViews.buttons["إيقاف"].firstMatch.tap(); say("the metronome starts and stops")
    // sound behind the lock
    if let b = find(web, ["شغّله في الخلفية"], 4) ?? { web.swipeUp(); return find(web, ["شغّله في الخلفية"], 4) }() { b.tap(); rest(6); shot("behind"); let lock = NSSelectorFromString("pressLockButton"); if XCUIDevice.shared.responds(to: lock) { XCUIDevice.shared.perform(lock); rest(6); XCUIDevice.shared.perform(lock); rest(2); shot("locked"); tree(home, "locked"); XCUIDevice.shared.press(.home); rest(1); home.swipeUp(); rest(2) }; web.activate(); rest(2); shot("unlocked") } else { say("no button for the background") }
    // the microphone
    web.terminate(); XCTAssertTrue(openIcon(), "the icon cannot be touched"); XCTAssertTrue(web.webViews.buttons["الموالف"].waitForExistence(timeout: 60), "it does not open a second time"); XCTAssertTrue(reach(web, "المترونوم", field(web)), "the metronome does not open again"); rest(1); XCTAssertEqual(speed(web), "100", "the speed after closing"); say("after closing and opening the speed is \(speed(web))")
    _ = reach(web, "رجوع", web.webViews.buttons["الموالف"]); XCTAssertTrue(reach(web, "الموالف", web.webViews.buttons["شغّل الموالف"]), "the tuner does not open"); rest(1); web.webViews.buttons["شغّل الموالف"].tap()
    for k in 0..<4 { let ask = find(home, ["Allow", "OK"], 3) ?? find(web, ["Allow", "OK"], 2); if let ask { shot("microphone-\(k)"); ask.tap(); rest(1.5) } else { break } }
    rest(4); shot("tuner"); let on = web.webViews.buttons.matching(NSPredicate(format: "label CONTAINS %@", "أوقف")).firstMatch.exists; say(on ? "the tuner listens" : "the tuner: " + web.webViews.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " | "))
  }
  /// The entrance: a name, a login and a password, the recovery code, then the first page.
  /// A part of the page whose name holds these words; names of rows carry their second line too.
  func with(_ app: XCUIApplication, _ words: String) -> XCUIElement { app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND (elementType == %d OR elementType == %d OR elementType == %d)", words, XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.switch.rawValue, XCUIElement.ElementType.link.rawValue)).firstMatch }
  func texts(_ app: XCUIApplication) -> String { String(app.webViews.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " | ").prefix(700)) }
  func account(_ app: XCUIApplication) {
    let w = app.webViews; for (f, v) in [(w.textFields["اسمك"].firstMatch, "Sami"), (w.textFields["البريد أو اسم مستخدم"].firstMatch, "sami"), (w.secureTextFields["كلمة المرور"].firstMatch, "oud-2026-test")] { guard f.waitForExistence(timeout: 10) else { tree(app, "no-field"); XCTFail("a field of the entrance is missing"); return }; f.tap(); rest(1); app.typeText(v); rest(0.5) }
    if let d = find(app, ["Done", "selected", "checkmark"], 3) { d.tap(); rest(1) }; shot("account"); for _ in 0..<3 where !w.staticTexts["احفظ رمز الاستعادة"].exists { w.buttons["أنشئ الحساب"].firstMatch.tap(); _ = w.staticTexts["احفظ رمز الاستعادة"].waitForExistence(timeout: 25) }
    guard w.staticTexts["احفظ رمز الاستعادة"].exists else { tree(app, "no-code"); shot("no-code"); XCTFail("no recovery code after the form"); return }; shot("code"); let kept = with(app, "حفظته في مكان آمن"); if kept.waitForExistence(timeout: 6) { kept.tap() } else { say("no switch for the code: " + texts(app)) }; rest(1); shot("code-kept")
    for _ in 0..<3 where !w.buttons["ابدأ"].firstMatch.exists { w.buttons["تابع"].firstMatch.tap(); _ = w.buttons["ابدأ"].firstMatch.waitForExistence(timeout: 6) }; shot("about"); if w.buttons["ابدأ"].firstMatch.exists { w.buttons["ابدأ"].firstMatch.tap() }
    let first = with(app, "أضف أول مقطوعة").waitForExistence(timeout: 20); shot("after-entrance"); XCTAssertTrue(first, "the first page does not open after the entrance: " + texts(app)); if first { say("an account was made in the installed copy, and the first page is open") }
  }
  func field(_ app: XCUIApplication) -> XCUIElement { app.webViews.textFields["السرعة"].firstMatch }
  /// The page is drawn anew when it opens; its field is asked for its value only once it stands there.
  func speed(_ app: XCUIApplication) -> String { let f = field(app); for _ in 0..<4 { if f.waitForExistence(timeout: 6) { rest(0.6); if f.exists { return String(describing: f.value ?? "") } } }; tree(app, "no-speed"); shot("no-speed"); XCTFail("the field with the speed is gone: " + texts(app)); return "" }
  func type(_ app: XCUIApplication, _ s: String) {
    guard field(app).waitForExistence(timeout: 10) else { return }; field(app).tap(); rest(1.5); if s == "100" { shot("keypad") }
    for c in s { let k = app.keys[String(c)]; if k.waitForExistence(timeout: 3) { k.tap() } else { app.typeText(String(c)) } }
    if let d = find(app, ["Done", "selected", "checkmark"], 4) { d.tap() } else { tree(app, "keyboard"); app.webViews.staticTexts["المترونوم"].firstMatch.tap() }; rest(1)
  }

  /// The steps name the phone's own words, so they are read against the menus of the same phone in another language.
  func testWords() throws {
    let tag = ProcessInfo.processInfo.environment["TAG"] ?? "xx"
    open("?words"); XCTAssertTrue(safari.webViews.staticTexts["ثبّت ميزان أولاً"].waitForExistence(timeout: 150), "the steps are not on the first page"); rest(2); closeTip(); shot(tag + "-steps"); _ = follow(quoted(), tag, again: "?words")
  }
}
