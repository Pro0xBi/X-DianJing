// background.js

const LMS_STORAGE_KEY = '_localMasterSecret_';
const LMS_KEY_LENGTH_BYTES = 32;

/**
 * 确保本地主密钥 (LMS) 存在于 chrome.storage.local。
 * 如果不存在，则生成一个新的LMS并存储。
 * @returns {Promise<string>} 解析为LMS字符串的Promise
 */
async function ensureLMSExists() {
    try {
        const result = await new Promise((resolve, reject) => {
            chrome.storage.local.get([LMS_STORAGE_KEY], items => {
                if (chrome.runtime.lastError) {
                    return reject(chrome.runtime.lastError);
                }
                resolve(items);
            });
        });

        let lms = result[LMS_STORAGE_KEY];

        if (!lms) {
            console.log('Local Master Secret not found. Generating a new one...');
            const randomBytes = new Uint8Array(LMS_KEY_LENGTH_BYTES);
            self.crypto.getRandomValues(randomBytes); // Use self.crypto instead of window.crypto

            let binaryString = '';
            for (let i = 0; i < randomBytes.length; i++) {
                binaryString += String.fromCharCode(randomBytes[i]);
            }
            lms = btoa(binaryString); 
            
            await new Promise((resolve, reject) => {
                chrome.storage.local.set({ [LMS_STORAGE_KEY]: lms }, () => {
                    if (chrome.runtime.lastError) {
                        return reject(chrome.runtime.lastError);
                    }
                    console.log('New Local Master Secret generated and stored.');
                    resolve();
                });
            });
        } else {
        }
        return lms;
    } catch (error) {
        console.error('Error ensuring LMS exists:', error);
        throw new Error('Failed to ensure Local Master Secret availability.');
    }
}

ensureLMSExists().catch(error => {
    console.error("Failed to initialize LMS on script load:", error);
});

// AI Request Handler Functions
async function handleAIRequest(payload) {
    try {
        const { provider, model, messages, timeoutMs = 30000 } = payload;
        
        // Get active configuration
        const activeConfig = await getActiveConfigDecrypted();
        if (!activeConfig) {
            throw new Error('No active API configuration found');
        }
        
        // Use configured provider if 'auto' is specified
        const actualProvider = provider === 'auto' ? activeConfig.provider : provider;
        
        // Validate provider matches (skip validation for 'auto')
        if (provider !== 'auto' && activeConfig.provider !== provider) {
            throw new Error(`Provider mismatch: requested ${provider}, configured ${activeConfig.provider}`);
        }
        
        // Build request based on actual provider
        const requestConfig = buildAPIRequest(actualProvider, model, messages, activeConfig.apiKey);
        
        // Execute request with timeout
        const response = await executeAPIRequest(requestConfig, timeoutMs);
        
        return { ok: true, data: response };
        
    } catch (error) {
        console.error('[Background] handleAIRequest error:', error);
        return {
            ok: false,
            error: {
                code: categorizeError(error),
                message: error.message,
                status: error.status
            }
        };
    }
}

async function checkActiveConfig() {
    try {
        const result = await chrome.storage.local.get(['apiConfigs']);
        const configs = result.apiConfigs || [];
        const activeConfig = configs.find(c => c.isActive);
        return !!activeConfig;
    } catch (error) {
        console.error('[Background] checkActiveConfig error:', error);
        return false;
    }
}

async function getActiveConfigDecrypted() {
    try {
        const lms = await getLMS();
        const result = await chrome.storage.local.get(['apiConfigs']);
        const configs = result.apiConfigs || [];
        
        const activeConfigIndex = configs.findIndex(c => c.isActive);
        if (activeConfigIndex === -1) {
            return null;
        }
        
        const activeConfig = configs[activeConfigIndex];
        
        // Decrypt API key using the same logic as frontend
        const decryptedKey = await decryptAPIKey(activeConfig.encryptedApiKey, lms);
        
        return {
            provider: activeConfig.provider,
            apiKey: decryptedKey,
            model: activeConfig.model
        };
        
    } catch (error) {
        console.error('[Background] getActiveConfigDecrypted error:', error);
        return null;
    }
}

async function getLMS() {
    return new Promise((resolve, reject) => {
        chrome.storage.local.get([LMS_STORAGE_KEY], (result) => {
            if (chrome.runtime.lastError) {
                return reject(chrome.runtime.lastError);
            }
            const lms = result[LMS_STORAGE_KEY];
            if (!lms) {
                return reject(new Error('Local Master Secret not found'));
            }
            resolve(lms);
        });
    });
}

async function decryptAPIKey(encryptedPackage, localMasterSecretString) {
    try {
        const crypto = globalThis.crypto || self.crypto;
        let dek;
        const iv = new Uint8Array(encryptedPackage.iv);
        const encryptedData = new Uint8Array(encryptedPackage.encryptedData);

        if (encryptedPackage.key && encryptedPackage.key.length > 0) {
            // Old format handling
            dek = await crypto.subtle.importKey(
                "raw",
                new Uint8Array(encryptedPackage.key),
                { name: "AES-GCM", length: 256 },
                true,
                ["encrypt", "decrypt"]
            );
        } else if (encryptedPackage.salt && encryptedPackage.salt.length > 0) {
            // New format: derive key from LMS and salt
            const salt = new Uint8Array(encryptedPackage.salt);
            dek = await getDerivedKey(localMasterSecretString, salt);
        } else {
            throw new Error('Invalid encrypted package: missing key or salt');
        }

        const decrypted = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: iv },
            dek,
            encryptedData
        );

        return new TextDecoder().decode(decrypted);
    } catch (error) {
        throw new Error('Failed to decrypt API key: ' + error.message);
    }
}

async function getDerivedKey(localMasterSecretString, saltArrayBuffer) {
    try {
        const crypto = globalThis.crypto || self.crypto;
        
        const masterSecretBytes = Uint8Array.from(atob(localMasterSecretString), c => c.charCodeAt(0));

        const importedMasterKey = await crypto.subtle.importKey(
            "raw",
            masterSecretBytes.buffer,
            { name: "PBKDF2" },
            false,
            ["deriveBits"]
        );

        const derivedKeyBits = await crypto.subtle.deriveBits(
            {
                name: "PBKDF2",
                salt: saltArrayBuffer,
                iterations: 100000,
                hash: "SHA-256"
            },
            importedMasterKey,
            256
        );

        const derivedAesGcmKey = await crypto.subtle.importKey(
            "raw",
            derivedKeyBits,
            { name: "AES-GCM", length: 256 },
            true,
            ["encrypt", "decrypt"]
        );

        return derivedAesGcmKey;
    } catch (error) {
        throw new Error('Key derivation failed: ' + error.message);
    }
}

function buildAPIRequest(provider, model, messages, apiKey) {
    const configs = {
        openai: {
            url: 'https://api.openai.com/v1/chat/completions',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: {
                model: model || 'gpt-3.5-turbo',
                messages: messages,
                max_tokens: 5000,
                temperature: 0.7
            }
        },
        deepseek: {
            url: 'https://api.deepseek.com/v1/chat/completions', 
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: {
                model: model || 'deepseek-chat',
                messages: messages,
                max_tokens: 5000,
                temperature: 0.7
            }
        }
    };
    
    const config = configs[provider];
    if (!config) {
        throw new Error(`Unsupported provider: ${provider}`);
    }
    
    return config;
}

async function executeAPIRequest(requestConfig, timeoutMs) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    
    try {
        const response = await fetch(requestConfig.url, {
            method: 'POST',
            headers: requestConfig.headers,
            body: JSON.stringify(requestConfig.body),
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
            const errorText = await response.text();
            const error = new Error(`API request failed: ${response.status} ${response.statusText}`);
            error.status = response.status;
            error.response = errorText;
            throw error;
        }
        
        const data = await response.json();
        
        // Extract content from response
        const content = data.choices?.[0]?.message?.content || '';
        
        return {
            content: content,
            raw: data
        };
        
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            const timeoutError = new Error('Request timeout');
            timeoutError.code = 'TIMEOUT';
            throw timeoutError;
        }
        throw error;
    }
}

function categorizeError(error) {
    if (error.code === 'TIMEOUT') return 'TIMEOUT';
    if (error.status === 401) return 'AUTH';
    if (error.status === 429) return 'QUOTA';
    if (error.status >= 400 && error.status < 500) return 'BAD_REQUEST';
    if (error.status >= 500) return 'SERVER';
    if (error.message.includes('network') || error.message.includes('fetch')) return 'NETWORK';
    return 'UNKNOWN';
}

// Listener for messages from content scripts or other parts of the extension
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Verify the sender of the message
  if (sender.id !== chrome.runtime.id) {
    console.warn(
      "AISafeGuard: Message received from an unexpected sender id:",
      sender.id,
      "Expected sender id:",
      chrome.runtime.id,
      "Message:",
      message
    );
    // It's important to return false if you are not going to call sendResponse for this message,
    // especially if other parts of the listener might return true for asynchronous responses.
    // This tells the browser that the message channel can be closed.
    return false;
  }

  if (message.action === "openOptionsPage") {
    chrome.runtime.openOptionsPage();
    return false;
  }

  if (message.type === 'performAIRequest') {
    handleAIRequest(message.payload)
      .then(result => sendResponse(result))
      .catch(error => {
        console.error('[Background] AI request failed:', error);
        sendResponse({ 
          ok: false, 
          error: { 
            code: 'UNKNOWN', 
            message: error.message,
            status: error.status 
          } 
        });
      });
    return true; // Keep channel open for async response
  }

  if (message.type === 'hasActiveConfig') {
    checkActiveConfig()
      .then(hasConfig => sendResponse({ hasConfig }))
      .catch(() => sendResponse({ hasConfig: false }));
    return true; // Keep channel open for async response
  }

  return false;
});

// Optional: Add a listener for when the extension is installed or updated
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === "install") {
    console.log("Extension installed. Ensuring LMS is created.");
    ensureLMSExists().catch(error => {
        console.error("Failed to initialize LMS on install:", error);
    });
    // Optionally open options page on first install
    // chrome.runtime.openOptionsPage(); 
  } else if (details.reason === "update") {
    console.log("Extension updated. Ensuring LMS exists (e.g., if storage was cleared).");
    ensureLMSExists().catch(error => {
        console.error("Failed to initialize LMS on update:", error);
    });
  }
}); 