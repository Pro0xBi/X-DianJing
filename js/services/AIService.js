class AIService {
  constructor(eventManager, rolesConfig, defaultRoleID, apiConfigManager) {
    this.eventManager = eventManager;
    this.rolesConfig = rolesConfig;         // Store injected rolesConfig
    this.defaultRoleID = defaultRoleID;     // Store injected defaultRoleID
    this.apiConfigManager = apiConfigManager; // 
    this.currentRole = null;
    this.customSystemPrompt = null;
    this.decryptedApiKey = null;  // Store decrypted API key
    this.isInitialized = false;  // Add initialization state flag

    // Added: custom mode related properties
    this.customUserPrompt = null;
    this.isAnalysisCurrentlyInProgress = false; // NEW: Analysis lock flag
    this.analysisLockTimeout = null; // Timeout to auto-unlock analysis

    // +++ Define custom prompt storage key +++
    this.CUSTOM_PROMPTS_STORAGE_KEY = 'userCustomTwitterPrompts_v1'; // Use a clear key name
    

    // --- Bind event handler methods ---
    this._handleRoleChanged = this._handleRoleChanged.bind(this);
    this._handleConfigUpdated = this._handleConfigUpdated.bind(this);
    this._handlePromptsUpdated = this._handlePromptsUpdated.bind(this); // <-- Ensure this line exists and is correct

    // --- Check eventManager and add subscriptions ---
    if (this.eventManager) {
      try {
        // Subscribe to role:changed
        this.eventManager.subscribe('role:changed', this._handleRoleChanged);
        

        // Subscribe to config:updated  <-- Newly added subscription
        this.eventManager.subscribe('config:updated', this._handleConfigUpdated);
        


        // --- Add/ensure prompts:updated subscription exists --- 
        this.eventManager.subscribe('prompts:updated', this._handlePromptsUpdated);
        // --- End add/ensure ---

      } catch (subscribeError) {
      }
    } else {
    }

    if (this.rolesConfig && this.defaultRoleID) {
      this.currentRole = this.rolesConfig.find(role => role.id === this.defaultRoleID);
      if (!this.currentRole && this.rolesConfig.length > 0) {
        this.currentRole = this.rolesConfig[0];
      }
    } else {
      console.warn('[AIService Constructor] rolesConfig or defaultRoleID not provided/available. Cannot set initial currentRole.');
    }
  }

  // Added: method to save to storage
  async saveToStorage(data) {
   
    

    try {
      // Validate data
      if (!data || !data.systemPrompt || !data.userPrompt) {
        
        throw new Error('Invalid data format');
      }

      // Save to Chrome storage
      await new Promise((resolve, reject) => {
        chrome.storage.sync.set(
          { [this.CUSTOM_PROMPTS_STORAGE_KEY]: data }, // MODIFIED: use new storage key
          () => {
            if (chrome.runtime.lastError) {
              
              reject(new Error(`${this.STORAGE_ERROR_PREFIX}: ${chrome.runtime.lastError.message}`)); // STORAGE_ERROR_PREFIX undefined, temporarily removed
            } else {
              
              resolve();
            }
          }
        );
      });

      
      return true;
    } catch (error) {
      
      
      return false;
    }
  }

  
  async loadFromStorage() {
    

    try {
      const result = await new Promise((resolve) => {
        chrome.storage.sync.get([this.CUSTOM_PROMPTS_STORAGE_KEY], (storageResult) => { // MODIFIED: use new storage key
          if (chrome.runtime.lastError) {
            
            resolve(null);
          } else {
            const loadedData = storageResult[this.CUSTOM_PROMPTS_STORAGE_KEY];
            
            resolve(loadedData);
          }
        });
      });

     

      return result;
    } catch (error) {
      
      return null;
    }
  }

  async initialize() {
    
    this.isInitialized = false;

    try {
      const hasConfig = await this._checkActiveConfigInBackground();

      if (hasConfig) {
        // Store that we have an active config, but don't cache the key
        this.currentConfig = { hasActiveConfig: true };
        this.decryptedApiKey = null; // Don't store key in content script
        
      } else {
        this.currentConfig = null;
        this.decryptedApiKey = null;
      }

      this.isInitialized = true;

    } catch (error) {
      this.isInitialized = false;
      console.error('Failed to initialize AIService:', error);
      throw error;
    }
  }

  checkInitialized() {
    if (!this.isInitialized) {
       throw new Error('AIService 尚未初始化，请先调用 initialize()');
    }
    if (!this.currentConfig || !this.decryptedApiKey) {
    }
  }

  _handleRoleChanged(eventData) {
    const newRole = eventData?.role;

    if (!newRole || typeof newRole.id !== 'string' || newRole.id.trim() === '' || typeof newRole.name !== 'string' || newRole.name.trim() === '') {
      
      return;
    }

    if (this.currentRole && this.currentRole.id === newRole.id) {
        return;
    }

    this.currentRole = newRole;

    
  }

  getRole() {
    return this.currentRole;
  }


  setCustomPrompts(systemPrompt, userPrompt) {
    
    if (!systemPrompt || !userPrompt) {
      throw new Error('系统提示词和用户提示词不能为空');
    }

    this.customSystemPrompt = systemPrompt;
    this.customUserPrompt = userPrompt;

   
  }

  // Helper method to validate analysis preconditions
  validateAnalysisPrerequisites() {
    this.checkInitialized();

    if (this.isAnalysisCurrentlyInProgress) {
      throw new Error('分析操作已在进行中，请稍后重试。');
    }

    if (!this.currentConfig?.hasActiveConfig) {
      throw new Error('请先配置API');
    }
  }

  // Helper method to publish analysis events
  publishAnalysisEvent(eventType, data) {
    if (!this.eventManager) return;
    
    try {
      this.eventManager.publish(eventType, data);
    } catch (publishError) {
      console.warn(`[AIService] Failed to publish ${eventType} event:`, publishError);
    }
  }

  // Helper method to perform single analysis attempt
  async performAnalysisAttempt(tweetData, background_info, options) {
    const data = typeof tweetData === 'string' ? { text: tweetData } : tweetData;
    
    // In background architecture, we call the backend directly without specifying provider
    // The backend will use whatever provider is configured
    return await this.callAPI('auto', data, background_info, options);
  }

  // Helper method to determine if error is retryable
  isRetryableError(error, attemptNumber, maxRetries) {
    return !(attemptNumber === maxRetries || 
             error.message.includes('API') || 
             error.name === 'AbortError');
  }

  // Helper method to wait between retries
  async waitForRetry(attemptNumber) {
    await new Promise(resolve => setTimeout(resolve, 1000 * (attemptNumber + 1)));
  }

  // Main analyze method - now cleaner and focused
  async analyze(tweetData, mode, background_info = '', options = {}) {
    // Validate prerequisites
    this.validateAnalysisPrerequisites();

    const tweetId = tweetData?.tweetId || null;
    const maxRetries = 2;
    
    // Acquire analysis lock with auto-timeout (60 seconds)
    this.isAnalysisCurrentlyInProgress = true;
    this.analysisLockTimeout = setTimeout(() => {
      console.warn('[AIService] Analysis lock auto-released after 60 seconds timeout');
      this.isAnalysisCurrentlyInProgress = false;
      this.analysisLockTimeout = null;
    }, 60000);
    
    try {
      // Retry loop with exponential backoff
      for (let i = 0; i <= maxRetries; i++) {
        const attempt = i + 1;
        const timestamp = Date.now();

        // Publish analysis started event
        this.publishAnalysisEvent('ai:analysis:started', {
          tweetId,
          timestamp,
          attempt
        });

        try {
          // Perform analysis attempt
          const analysisResult = await this.performAnalysisAttempt(tweetData, background_info, options);

          // Publish success event
          this.publishAnalysisEvent('ai:analysis:completed', {
            tweetId,
            result: analysisResult,
            timestamp: Date.now()
          });

          return analysisResult;

        } catch (error) {
          // Check if error is retryable
          if (!this.isRetryableError(error, i, maxRetries)) {
            // Publish error event
            this.publishAnalysisEvent('ai:analysis:error', {
              tweetId,
              error: { message: error.message, name: error.name },
              timestamp: Date.now()
            });
            throw error;
          }

          // Wait before retry
          await this.waitForRetry(i);
        }
      }
    } finally {
      // Always release the analysis lock and clear timeout
      this.isAnalysisCurrentlyInProgress = false;
      if (this.analysisLockTimeout) {
        clearTimeout(this.analysisLockTimeout);
        this.analysisLockTimeout = null;
      }
    }
  }

  // Helper method to prepare prompts from various sources
  preparePrompts(options) {
    const liveSystemPrompt = options?.customSystemPrompt;
    const liveUserPrompt = options?.customUserPrompt;
    const hasLivePrompts = typeof liveSystemPrompt === 'string' && liveSystemPrompt.trim() && 
                          typeof liveUserPrompt === 'string' && liveUserPrompt.trim();

    if (hasLivePrompts) {
      return {
        systemPrompt: { role: "system", content: liveSystemPrompt },
        userPromptTemplate: liveUserPrompt
      };
    }

    // Use preset role
    if (!this.currentRole || typeof this.currentRole.systemPrompt !== 'string' || !this.currentRole.userPromptTemplate) {
      throw new Error('无法获取有效的预设角色提示词。');
    }
    return {
      systemPrompt: { role: "system", content: this.currentRole.systemPrompt },
      userPromptTemplate: this.currentRole.userPromptTemplate
    };
  }

  // Helper method to replace variables in user prompt
  replacePromptVariables(userPromptTemplate, tweetData, background_info) {
    if (typeof userPromptTemplate !== 'string') {
      throw new Error('内部错误：用户提示模板无效。');
    }

    const variables = {
      text: tweetData.text || '',
      author: tweetData.author || '',
      replies: tweetData.replies || '0',
      retweets: tweetData.retweets || '0',
      likes: tweetData.likes || '0',
      views: tweetData.views || '0',
      background_info: background_info
    };

    let userPrompt = userPromptTemplate;
    Object.entries(variables).forEach(([key, value]) => {
      userPrompt = userPrompt.replace(new RegExp(`{${key}}`, 'g'), String(value ?? ''));
    });

    return userPrompt;
  }

  // Helper method to make API request with proper configuration
  async makeAPIRequest(provider, systemPrompt, userPrompt) {
    try {
      // Send AI request to background script
      const response = await chrome.runtime.sendMessage({
        type: 'performAIRequest',
        payload: {
          provider: provider,
          messages: [
            systemPrompt,
            {
              "role": "user",
              "content": userPrompt
            }
          ],
          timeoutMs: 30000
        }
      });

      if (response.ok) {
        return response.data.content;
      } else {
        const error = response.error;
        throw new Error(this._formatErrorMessage(error));
      }

    } catch (error) {
      if (error.message.includes('Extension context invalidated')) {
        throw new Error('扩展已重新加载，请刷新页面后重试');
      }
      throw error;
    }
  }

  _formatErrorMessage(error) {
    const errorMessages = {
      'TIMEOUT': '请求超时，请重试',
      'AUTH': 'API 密钥无效，请检查配置',
      'QUOTA': 'API 配额已用完，请稍后重试',
      'NETWORK': '网络错误，请检查连接',
      'SERVER': '服务器错误，请稍后重试',
      'BAD_REQUEST': '请求参数错误'
    };
    
    return errorMessages[error.code] || `API调用失败: ${error.message}`;
  }

  async _checkActiveConfigInBackground() {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'hasActiveConfig'
      });
      return response.hasConfig;
    } catch (error) {
      console.error('[AIService] Failed to check active config:', error);
      return false;
    }
  }

  // Unified API call method
  async callAPI(provider, tweetData, background_info = '', options = {}) {
    try {
      // Prepare prompts
      const { systemPrompt, userPromptTemplate } = this.preparePrompts(options);
      
      // Replace variables in user prompt
      const userPrompt = this.replacePromptVariables(userPromptTemplate, tweetData, background_info);
      
      // Make API request
      return await this.makeAPIRequest(provider, systemPrompt, userPrompt);
      
    } catch (error) {
      console.error(`[AIService] ${provider} API调用错误:`, error);
      throw error;
    }
  }

  // Legacy methods for backward compatibility
  async callOpenAI(tweetData, background_info = '', options = {}) {
    return this.callAPI('openai', tweetData, background_info, options);
  }

  async callDeepSeek(tweetData, background_info = '', options = {}) {
    return this.callAPI('deepseek', tweetData, background_info, options);
  }

  async _handleConfigUpdated(eventData) {

    try {
      const hasConfig = await this._checkActiveConfigInBackground();

      if (hasConfig) {
        const oldHasKey = !!this.currentConfig?.hasActiveConfig;
        // Store that we have an active config, but don't cache the key
        this.currentConfig = { hasActiveConfig: true };
        this.decryptedApiKey = null; // Don't store key in content script
        
      } else {
        this.currentConfig = null;
        this.decryptedApiKey = null;
      }

    } catch (error) {
      console.error('[AIService] Failed to reload active config after update:', error);
      this.currentConfig = null;
      this.decryptedApiKey = null;
    }
  }


  _handlePromptsUpdated(eventData) {

      const systemPrompt = eventData?.systemPrompt;
      const userPrompt = eventData?.userPrompt;

      if (typeof systemPrompt !== 'string' || typeof userPrompt !== 'string') {
           return;
      }

      if (systemPrompt === this.customSystemPrompt && userPrompt === this.customUserPrompt) {
          return;
      }


      this.customSystemPrompt = systemPrompt;
      this.customUserPrompt = userPrompt;

  }

  // Added: check if there is an active configuration
  hasActiveConfig() {
      // Return true only when initialize() has run and found valid config
      return !!this.currentConfig?.hasActiveConfig;
  }

  // NEW: Method to check lock status (optional, for consumers like AnalyzeButton if needed)
  isAnalysisLocked() {
    return this.isAnalysisCurrentlyInProgress;
  }

  // Emergency method to force unlock analysis (for debugging/recovery)
  forceUnlockAnalysis() {
    const wasLocked = this.isAnalysisCurrentlyInProgress;
    this.isAnalysisCurrentlyInProgress = false;
    if (this.analysisLockTimeout) {
      clearTimeout(this.analysisLockTimeout);
      this.analysisLockTimeout = null;
    }
    console.warn('[AIService] Force unlocked analysis. Was locked:', wasLocked);
    return wasLocked;
  }
}
