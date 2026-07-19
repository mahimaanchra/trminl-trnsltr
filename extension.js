const vscode = require('vscode');
const config = require('./config');
/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    console.log('Terminal Translator is now active!');

    let disposable = vscode.commands.registerCommand('trminl-trnsltr.translateError', async function () {
        
        let highlightedText = "";
        const editor = vscode.window.activeTextEditor;

        // 1. Check if text is highlighted in the main code editor
        if (editor && !editor.selection.isEmpty) {
            highlightedText = editor.document.getText(editor.selection);
        } 
        // 2. If not, grab the highlighted text from the terminal using the clipboard!
        else {
            await vscode.commands.executeCommand('workbench.action.terminal.copySelection');
            highlightedText = await vscode.env.clipboard.readText();
        }

        // 3. Final safety check
        if (!highlightedText || highlightedText.trim() === "") {
            vscode.window.showWarningMessage('Please highlight an error message first!');
            return;
        }

        vscode.window.showInformationMessage('Translating...');

        try {
            // NOTE: Consider moving this API key to a secure environment variable in production!
            const apiKey = config.apiKey; 
            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`;
            
            const promptText = `You are an expert developer. Explain this terminal error in one simple sentence. Then, provide exactly ONE single, best code snippet to fix it. Do not provide multiple options, alternative solutions, or long explanations. Keep it extremely brief. Use Markdown. Error: ${highlightedText}`;

            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] })
            });

            const rawData = await response.json();
            const data = /** @type {any} */ (rawData);

            if (data && data.candidates && data.candidates[0]) {
                const aiTranslation = data.candidates[0].content.parts[0].text;
                
                // 1. Create a Webview Panel beside the current editor
                const panel = vscode.window.createWebviewPanel(
                    'errorTranslator', 
                    'Translation Result', 
                    vscode.ViewColumn.Beside, // Opens a split-screen tab
                    { enableScripts: true }
                );

                // 2. Load the HTML UI
                panel.webview.html = getWebviewContent();

                // 3. Send the AI text to the Webview to be rendered
                panel.webview.postMessage({ text: aiTranslation });

            } else if (data && data.error) {
                vscode.window.showErrorMessage(`Gemini Error: ${data.error.message}`);
            } else {
                vscode.window.showErrorMessage(`Raw Response: ${JSON.stringify(data)}`);
            }
        } catch (error) {
            if (error instanceof Error) {
                vscode.window.showErrorMessage(`Code Error: ${error.message}`);
            } else {
                vscode.window.showErrorMessage(`Code Error: ${String(error)}`);
            }
        }
    });

    context.subscriptions.push(disposable);
}

// 4. The function that returns the HTML layout for the Webview
function getWebviewContent() {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <!-- We use marked.js from a CDN to instantly convert Markdown to HTML -->
    <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
    <style>
        /* Using VS Code's built-in CSS variables so the panel matches the user's current theme! */
        body { 
            font-family: var(--vscode-font-family); 
            padding: 20px; 
            line-height: 1.6; 
            color: var(--vscode-editor-foreground); 
        }
        pre { 
            background: var(--vscode-textCodeBlock-background); 
            padding: 15px; 
            border-radius: 6px; 
            overflow-x: auto; 
        }
        code { 
            font-family: var(--vscode-editor-font-family); 
            background: var(--vscode-textCodeBlock-background);
            padding: 2px 4px;
            border-radius: 3px;
        }
    </style>
</head>
<body>
    <div id="content">Loading translation UI...</div>
    <script>
        // Listen for the message from the extension containing the AI text
        window.addEventListener('message', event => {
            const message = event.data;
            // Parse the Markdown into standard HTML and inject it into the DOM
            document.getElementById('content').innerHTML = marked.parse(message.text);
        });
    </script>
</body>
</html>`;
}

function deactivate() {}

module.exports = { activate, deactivate };