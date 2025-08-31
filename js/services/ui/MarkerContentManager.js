class MarkerContentManager {
    /**
     * 创建 MarkerContentManager V2 实例
     * @param {object} options - 配置选项
     * @param {object} options.context - ComponentContext实例 (必需)
     * @param {boolean} [options.useCache=true] - 是否使用缓存
     * @param {number} [options.cacheSize=100] - 缓存大小
     * @param {object} [options.config] - 其他配置
     */
    constructor(options = {}) {
        if (!options.context) {
            throw new Error('[MarkerContentManager] ComponentContext is required');
        }
        
        this.context = options.context;
        this.eventManager = this.context.getEventManager();
        
        this.config = {
            useCache: options.useCache !== undefined ? options.useCache : true,
            cacheSize: options.cacheSize || 100,
            ...options.config
        };
        
        this.initialized = false;
        this.cache = new Map();
        this.currentContent = null;
        this.unsubscribeFunctions = [];
        
    }

    /**
     * 初始化管理器
     * @returns {Promise<void>}
     */
    async initialize() {
        if (this.initialized) {
            return;
        }
        
        try {
            await this._ensureComponentFactory();
            
            this._subscribeToEvents();
            
            this.initialized = true;
            
            this.eventManager.publish('markerContentManager:initialized', this);
            
        } catch (error) {
            throw error;
        }
    }
    
    /**
     * 确保组件工厂可用
     * @private
     */
    async _ensureComponentFactory() {
        if (this.componentFactory) {
            return;
        }
        
        if (window.serviceContainer && typeof window.serviceContainer.get === 'function') {
            this.componentFactory = window.serviceContainer.get('componentFactory');
        }
        
        if (!this.componentFactory) {
            throw new Error('[MarkerContentManager] ComponentFactory not available from ServiceContainer');
        }
    }
    
    /**
     * 订阅相关事件
     * @private
     */
    _subscribeToEvents() {
        this.unsubscribeFunctions.forEach(unsubscribe => unsubscribe());
        this.unsubscribeFunctions = [];
        
        const unsubTweetSelected = this.eventManager.subscribe(
            'tweet:selected', 
            this._handleTweetSelected.bind(this)
        );
       
        const unsubThemeChanged = this.eventManager.subscribe(
            'theme:changed',
            this._handleThemeChanged.bind(this)
        );
        
        this.unsubscribeFunctions.push(
            unsubTweetSelected,
            unsubThemeChanged
        );
        
       
    }

    /**
     * 处理推文选择事件
     * @param {object} tweetData - 推文数据 
     * @private
     */
    _handleTweetSelected(tweetData) {
        try {
            const content = this.createContent(tweetData);
            
            this.eventManager.publish('markerContent:created', {
                content,
                tweetData,
                manager: this
            });
        } catch (error) {
           
            
            this.eventManager.publish('markerContent:error', {
                error,
                tweetData,
                manager: this
            });
        }
    }
    
    /**
     * 处理主题变更事件
     * @param {object} themeData - 主题数据
     * @private
     */
    _handleThemeChanged(themeData) {
        if (!this.currentContent) {
            return;
        }
        
        try {
            this._updateThemeStyles(themeData);
            
           
        } catch (error) {
           
        }
    }
    
    /**
     * 更新分析结果显示
     * @param {HTMLElement} container - 结果容器元素
     * @param {string|object} result - 分析结果
     * @private
     */
    _updateAnalysisResult(container, result) {
        if (!container) return;
        container.textContent = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        container.classList.add('loaded'); // 标记为已加载，可用于样式
      
    }

    /**
     * 更新主题相关样式
     * @param {object} themeData - 主题数据 { theme: 'light' | 'dark' }
     * @private
     */
    _updateThemeStyles(themeData) {
        if (!this.currentContent) return;
        const theme = themeData.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        this.currentContent.classList.remove('theme-light', 'theme-dark');
        this.currentContent.classList.add(`theme-${theme}`);
     
        this.eventManager.publish('markerContent:themeApplied', { theme, content: this.currentContent, manager: this });
    }
    
    /**
     * 创建标记内容
     * @param {object} tweetData - 推文数据
     * @returns {HTMLElement} 创建的内容元素
     */
    createContent(tweetData) {
        if (!this.initialized) {
        
        }

        if (!tweetData) {
            throw new Error('Tweet data is required');
        }

        const tweetId = tweetData.id || tweetData.tweetId;
        if (!tweetId) {
           
             throw new Error('Invalid tweet data provided (missing id/tweetId)');
        }

        if (this.config.useCache && this.cache.has(tweetId)) {
             const cachedContent = this.cache.get(tweetId);
             if (cachedContent instanceof HTMLElement) {
                 cachedContent.dataset.tweetId = tweetId;
             }
             this.currentContent = cachedContent;
            
             
             return cachedContent;
        }

        this.eventManager.publish('markerContent:creating', {
            tweetData,
            manager: this
        });

        const container = document.createElement('div');
        container.className = 'marker-content';
        container.dataset.tweetId = tweetId;

        try {
            const authorComponent = this.context.createComponent('author', {
                cache: true, // 保持和旧逻辑一致
                id: `author-${tweetId}` // 使用统一的 tweetId
                // context由ComponentContext.createComponent()自动注入
            });

            if (authorComponent && typeof authorComponent.updateAuthor === 'function') {
                authorComponent.updateAuthor({
                    displayName: tweetData.author?.name || 'Unknown',
                    username: tweetData.author?.username || '',
                    avatarUrl: tweetData.author?.avatarUrl || '', // 旧版本似乎没用，但保留
                    isVerified: tweetData.author?.isVerified || false
                });
                if (authorComponent.element) {
                    container.appendChild(authorComponent.element);
                }
            } else {
                // AuthorComponent创建失败时的回退显示
                const authorDiv = document.createElement('div');
                authorDiv.className = 'author-fallback';
                authorDiv.textContent = tweetData.author?.name || 'Unknown';
                container.appendChild(authorDiv);
            }

            const contentDiv = document.createElement('div');
            contentDiv.className = 'content'; // 保持 'content' 类名
            contentDiv.textContent = tweetData.text || '';
            container.appendChild(contentDiv);



            if (this.config.useCache) {
                
                this.cacheContent(tweetId, container);
            }

            this.currentContent = container;

           

            return container;
        } catch (error) {
            

            this.eventManager.publish('markerContent:error', {
                error,
                tweetData,
                manager: this
            });

            throw error;
        }
    }
    
    /**
     * 更新标记内容
     * @param {object} tweetData - 推文数据
     */
    updateContent(tweetData) {
        if (!this.currentContent) {
          
            return;
        }
        
        try {
            const newContent = this.createContent(tweetData);
            
            this.currentContent.parentNode.replaceChild(newContent, this.currentContent);
            this.currentContent = newContent;
            
           
        } catch (error) {
          
            throw error;
        }
    }
    
    /**
     * 检查是否有当前内容
     * @returns {boolean}
     */
    hasContent() {
        return !!this.currentContent;
    }
    
    /**
     * 获取当前内容
     * @returns {HTMLElement|null}
     */
    getCurrentContent() {
        return this.currentContent;
    }
    
    /**
     * 清除当前内容
     */
    clearContent() {
        if (this.currentContent && this.currentContent.parentNode) {
            this.currentContent.parentNode.removeChild(this.currentContent);
        }
        this.currentContent = null;
        
    }
    
    /**
     * 获取缓存的内容
     * @param {string} tweetId - 推文ID
     * @returns {HTMLElement|null}
     */
    getCachedContent(tweetId) {
        return this.cache.get(tweetId) || null;
    }
    
    /**
     * 缓存内容
     * @param {string} tweetId - 推文ID
     * @param {HTMLElement} content - 要缓存的内容
     */
    cacheContent(tweetId, content) {
        if (this.cache.size >= this.config.cacheSize) {
            const firstKey = this.cache.keys().next().value;
            this.cache.delete(firstKey);
        }
        this.cache.set(tweetId, content);
    }
    
    /**
     * 清除所有缓存
     */
    clearCache() {
        this.cache.clear();
      
    }
    
    /**
     * 销毁管理器
     */
    destroy() {
        this.unsubscribeFunctions.forEach(unsubscribe => unsubscribe());
        this.unsubscribeFunctions = [];
        
        this.clearContent();
        
        this.clearCache();
        
        this.initialized = false;
        this.componentFactory = null;
        
      
    }
}

// MarkerContentManager通过ServiceContainer管理，无需全局暴露

