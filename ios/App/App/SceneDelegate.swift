import UIKit
import Capacitor
import PDFKit
import Vision

class RepflowViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WorkoutPDFPlugin())
    }
}

@objc(WorkoutPDFPlugin)
public class WorkoutPDFPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WorkoutPDFPlugin"
    public let jsName = "WorkoutPDF"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]

    @objc func read(_ call: CAPPluginCall) {
        guard let encoded = call.getString("base64") else {
            call.reject("Le fichier PDF est vide.")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            guard let data = Data(base64Encoded: encoded),
                  let pdf = PDFDocument(data: data) else {
                call.reject("Impossible de lire ce PDF.")
                return
            }
            guard !pdf.isLocked else {
                call.reject("Ce PDF est verrouillé. Importez une copie sans mot de passe.")
                return
            }
            var pages = [String]()
            do {
                for index in 0..<pdf.pageCount {
                    guard let page = pdf.page(at: index) else { continue }
                    let text = try autoreleasepool { () throws -> String in
                        let text = (page.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        if !text.isEmpty { return text }
                        let bounds = page.bounds(for: .mediaBox)
                        let scale = 2000 / max(1, max(bounds.width, bounds.height))
                        let size = CGSize(width: bounds.width * scale, height: bounds.height * scale)
                        guard let image = page.thumbnail(of: size, for: .mediaBox).cgImage else { return "" }
                        let request = VNRecognizeTextRequest()
                        request.recognitionLevel = .accurate
                        request.recognitionLanguages = ["fr-FR", "en-US"]
                        try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
                        return (request.results ?? []).compactMap {
                            $0.topCandidates(1).first?.string
                        }.joined(separator: "\n")
                    }
                    pages.append(text)
                }
                call.resolve(["text": pages.joined(separator: "\n")])
            } catch {
                call.reject("Échec de la reconnaissance du texte dans le PDF.")
            }
        }
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = RepflowViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
