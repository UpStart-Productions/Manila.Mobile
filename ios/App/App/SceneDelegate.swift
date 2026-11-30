import UIKit
import Capacitor

/// iOS 27 SDK requires the UIScene life cycle. The window and its CAPBridgeViewController come from
/// Main.storyboard (UISceneStoryboardFile in Info.plist); URL opens (Google sign-in callback,
/// com.yourmanila.app://) are forwarded to Capacitor here instead of the app delegate.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        // The web view shrinks when the keyboard opens; behind it is the app's window. Make that one
        // window white (not the default black) so nothing dark shows around the keyboard's corners.
        // Only this window: iOS also keeps full-screen, see-through windows for the keyboard and text
        // effects, and painting those white hides the whole app (the 2026-11-30 white screen).
        window?.backgroundColor = .white
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        window?.backgroundColor = .white
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
