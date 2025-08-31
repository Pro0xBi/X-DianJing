/**
 * Security Utils Bundle
 * 
 * This file combines security and error handling utilities to optimize loading performance.
 * 
 * Included modules:
 * - cryptoUtils.js - API key encryption/decryption utilities
 * - ErrorHandler.js - Global error handling system
 * 
 * Generated from file consolidation optimization
 */

// =============================================================================
// Crypto Utils (from cryptoUtils.js)
// =============================================================================

/**
 * API密钥加密工具类
 * 使用 AES-GCM 算法进行加密
 * 数据加密密钥 (DEK) 通过 PBKDF2 从本地主密钥 (LMS) 和每个配置唯一的盐派生而来
 */

// 密码学参数常量
const PBKDF2_ITERATIONS = 100000;
const SALT_LENGTH_BYTES = 16; // 128 bits
const AES_KEY_LENGTH_BITS = 256;
const PBKDF2_HASH_ALGORITHM = 'SHA-256'; // PBKDF2 哈希算法

class CryptoUtils {
    /**
     * Get crypto interface for cross-environment compatibility
     * @returns {Crypto} crypto interface
     */
    static getCrypto() {
        return globalThis.crypto || self.crypto || window.crypto;
    }

    /**
     * 从本地主密钥和盐派生出数据加密密钥 (DEK)
     * @param {string} localMasterSecretString Base64编码的本地主密钥字符串
     * @param {Uint8Array} saltArrayBuffer 盐值
     * @returns {Promise<CryptoKey>} AES-GCM CryptoKey
     */
    static async getDerivedKey(localMasterSecretString, saltArrayBuffer) {
        try {
            const crypto = this.getCrypto();
            
            // 1. 将Base64本地主密钥字符串解码为 Uint8Array
            const masterSecretBytes = Uint8Array.from(atob(localMasterSecretString), c => c.charCodeAt(0));

            // 2. 导入本地主密钥作为 PBKDF2 的基础密钥材料
            const importedMasterKey = await crypto.subtle.importKey(
                "raw",
                masterSecretBytes.buffer, // 使用 .buffer 获取 ArrayBuffer
                { name: "PBKDF2" },
                false, // non-exportable
                ["deriveBits"]
            );

            // 3. 使用 PBKDF2 派生密钥位
            const derivedKeyBits = await crypto.subtle.deriveBits(
                {
                    name: "PBKDF2",
                    salt: saltArrayBuffer,
                    iterations: PBKDF2_ITERATIONS,
                    hash: PBKDF2_HASH_ALGORITHM,
                },
                importedMasterKey,
                AES_KEY_LENGTH_BITS // 派生出 AES-256 密钥所需的位数
            );

            // 4. 将派生出的密钥位导入为 AES-GCM CryptoKey
            const derivedAesGcmKey = await crypto.subtle.importKey(
                "raw",
                derivedKeyBits,
                { name: "AES-GCM", length: AES_KEY_LENGTH_BITS },
                true, // DEK 本身是可导出的，但我们不直接导出它
                ["encrypt", "decrypt"]
            );
            return derivedAesGcmKey;

        } catch (error) {
            console.error('Key derivation failed:', error);
            throw new Error('密钥派生失败');
        }
    }

    /**
     * 加密API密钥
     * @param {string} apiKeyString 要加密的API密钥明文
     * @param {string} localMasterSecretString Base64编码的本地主密钥字符串
     * @returns {Promise<{encryptedData: number[], iv: number[], salt: number[]}>}
     */
    static async encrypt(apiKeyString, localMasterSecretString) {
        if (!localMasterSecretString) {
            throw new Error('本地主密钥 (LMS) 未提供，无法加密。');
        }
        try {
            const crypto = this.getCrypto();
            
            // 生成随机IV (Initialization Vector)
            const iv = crypto.getRandomValues(new Uint8Array(12)); // AES-GCM 推荐 12 字节 IV

            // 生成随机Salt
            const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH_BYTES));

            // 派生加密密钥 (DEK)
            const dek = await this.getDerivedKey(localMasterSecretString, salt);
            
            // 加密数据
            const encrypted = await crypto.subtle.encrypt(
                { name: "AES-GCM", iv: iv },
                dek,
                new TextEncoder().encode(apiKeyString)
            );
            
            // 返回加密后的数据包 (以数字数组形式，以便于JSON序列化存储)
            return {
                encryptedData: Array.from(new Uint8Array(encrypted)),
                iv: Array.from(iv),
                salt: Array.from(salt)
            };
        } catch (error) {
            throw new Error('加密失败，请重试');
        }
    }

    /**
     * 解密API密钥
     * @param {{encryptedData: number[], iv: number[], key?: number[], salt?: number[]}} encryptedPackage 加密的数据包
     * @param {string} localMasterSecretString Base64编码的本地主密钥字符串 (新格式解密时需要)
     * @returns {Promise<string>}
     */
    static async decrypt(encryptedPackage, localMasterSecretString) {
        try {
            const crypto = this.getCrypto();
            let dek;
            const iv = new Uint8Array(encryptedPackage.iv);
            const encryptedData = new Uint8Array(encryptedPackage.encryptedData);

            if (encryptedPackage.key && encryptedPackage.key.length > 0) {
                // --- 旧格式处理 (用于数据迁移) ---
                console.warn("CryptoUtils: Decrypting using old format (direct key). Data should be migrated.");
                dek = await crypto.subtle.importKey(
                "raw",
                new Uint8Array(encryptedPackage.key),
                    { name: "AES-GCM", length: AES_KEY_LENGTH_BITS },
                true,
                ["encrypt", "decrypt"]
            );
            } else if (encryptedPackage.salt && encryptedPackage.salt.length > 0) {
                // --- 新格式处理 ---
                if (!localMasterSecretString) {
                    throw new Error('本地主密钥 (LMS) 未提供，无法解密新格式数据。');
                }
                const salt = new Uint8Array(encryptedPackage.salt);
                dek = await this.getDerivedKey(localMasterSecretString, salt);
            } else {
                throw new Error('无效的加密数据包：缺少key或salt');
            }

            // 解密数据
            const decrypted = await crypto.subtle.decrypt(
                { name: "AES-GCM", iv: iv },
                dek,
                encryptedData
            );

            return new TextDecoder().decode(decrypted);
        } catch (error) {
            console.error('Decryption failed:', error);
            if (error.message.startsWith('本地主密钥 (LMS) 未提供')) {
                throw error;
            }
            if (error.name === 'OperationError' && encryptedPackage.key) {
                 throw new Error('使用旧格式解密失败，可能是数据损坏或密钥不匹配。');
            } else if (error.name === 'OperationError') {
                 throw new Error('解密失败，可能是数据损坏、盐值不匹配或LMS不正确。');
            }
            throw new Error('解密操作失败，请检查数据是否正确或稍后重试');
        }
    }

    /**
     * 检查数据是否已加密 (支持新旧格式)
     * @param {any} data
     * @returns {boolean}
     */
    static isEncrypted(data) {
        try {
            if (!data || typeof data !== 'object') return false;

            const hasValidEncryptedData = Array.isArray(data.encryptedData) && data.encryptedData.length > 0 &&
                                          data.encryptedData.every(n => typeof n === 'number' && n >= 0 && n <= 255);
            const hasValidIv = Array.isArray(data.iv) && data.iv.length === 12 &&
                               data.iv.every(n => typeof n === 'number' && n >= 0 && n <= 255);

            if (!hasValidEncryptedData || !hasValidIv) return false;

            // 检查旧格式: 包含 key
            const hasOldKey = Array.isArray(data.key) && data.key.length === (AES_KEY_LENGTH_BITS / 8) && // 256 bits = 32 bytes
                   data.key.every(n => typeof n === 'number' && n >= 0 && n <= 255);
            
            // 检查新格式: 包含 salt
            const hasNewSalt = Array.isArray(data.salt) && data.salt.length === SALT_LENGTH_BYTES &&
                               data.salt.every(n => typeof n === 'number' && n >= 0 && n <= 255);

            if (hasOldKey && !hasNewSalt) return true; // 旧格式
            if (hasNewSalt && data.key === undefined) return true; // 新格式 (确保没有 key 字段)
            
            return false; // 其他情况视为无效或非加密数据
        } catch (error) {
            console.error('Data validation for encryption check failed:', error);
            return false;
        }
    }

    /**
     * 迁移旧数据到新的加密格式
     * @param {string} oldApiKey
     * @returns {Promise<{encryptedData: number[], iv: number[], key: number[]}>}
     */
    static async migrateOldData(oldApiKey) {
        if (!oldApiKey || typeof oldApiKey !== 'string') {
            throw new Error('无效的API密钥');
        }
        return await this.encrypt(oldApiKey);
    }
}

// =============================================================================
// Error Handler (from ErrorHandler.js)
// =============================================================================

/**
 * ErrorHandler - 全局错误处理系统
 * 
 * 统一管理组件错误、用户提示、错误日志
 * 替换各组件中重复的try-catch逻辑
 */
class ErrorHandler {
    constructor() {
        this.errorQueue = [];
        this.maxQueueSize = 50;
        this.isInitialized = false;
        this.userNotificationElement = null;
        
        // 错误级别
        this.ERROR_LEVELS = {
            LOW: 'low',
            MEDIUM: 'medium', 
            HIGH: 'high',
            CRITICAL: 'critical'
        };
        
        // 错误类型
        this.ERROR_TYPES = {
            COMPONENT: 'component',
            API: 'api',
            STORAGE: 'storage',
            NETWORK: 'network',
            VALIDATION: 'validation',
            UNKNOWN: 'unknown'
        };
    }
    
    /**
     * 初始化错误处理器
     */
    static initialize() {
        if (ErrorHandler.instance && ErrorHandler.instance.isInitialized) {
            return ErrorHandler.instance;
        }
        
        if (!ErrorHandler.instance) {
            ErrorHandler.instance = new ErrorHandler();
        }
        
        const instance = ErrorHandler.instance;
        
        try {
            // 创建用户通知元素
            instance.createNotificationElement();
            
            // 监听全局错误
            instance.setupGlobalErrorHandling();
            
            instance.isInitialized = true;
            console.log('[ErrorHandler] Initialized successfully');
            
        } catch (error) {
            console.error('[ErrorHandler] Initialization failed:', error);
        }
        
        return instance;
    }
    
    /**
     * 创建用户通知元素
     */
    createNotificationElement() {
        if (this.userNotificationElement) {
            return;
        }
        
        this.userNotificationElement = document.createElement('div');
        this.userNotificationElement.id = 'error-notification';
        this.userNotificationElement.className = 'error-notification hidden';
        this.userNotificationElement.innerHTML = `
            <div class="error-content">
                <div class="error-icon">⚠️</div>
                <div class="error-message"></div>
                <button class="error-close" type="button">×</button>
            </div>
        `;
        
        // 添加样式
        const style = document.createElement('style');
        style.textContent = `
            .error-notification {
                position: fixed;
                top: 20px;
                right: 20px;
                max-width: 400px;
                background: #fff;
                border: 1px solid #dc3545;
                border-radius: 6px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                z-index: 10001;
                transition: all 0.3s ease;
                transform: translateX(100%);
            }
            
            .error-notification:not(.hidden) {
                transform: translateX(0);
            }
            
            .error-notification.hidden {
                transform: translateX(100%);
                opacity: 0;
            }
            
            .error-notification.low {
                border-color: #ffc107;
                background: #fff3cd;
            }
            
            .error-notification.medium {
                border-color: #fd7e14;
                background: #fff0e6;
            }
            
            .error-notification.high {
                border-color: #dc3545;
                background: #f8d7da;
            }
            
            .error-notification.critical {
                border-color: #721c24;
                background: #f5c6cb;
                animation: pulse 2s infinite;
            }
            
            @keyframes pulse {
                0% { box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
                50% { box-shadow: 0 4px 20px rgba(220,53,69,0.4); }
                100% { box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
            }
            
            .error-content {
                display: flex;
                align-items: flex-start;
                padding: 12px 16px;
                gap: 8px;
            }
            
            .error-icon {
                flex-shrink: 0;
                font-size: 18px;
            }
            
            .error-message {
                flex: 1;
                font-size: 14px;
                line-height: 1.4;
                color: #333;
            }
            
            .error-close {
                background: none;
                border: none;
                font-size: 18px;
                color: #666;
                cursor: pointer;
                padding: 0;
                width: 20px;
                height: 20px;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            
            .error-close:hover {
                color: #333;
            }
        `;
        
        document.head.appendChild(style);
        document.body.appendChild(this.userNotificationElement);
        
        // 绑定关闭事件
        this.userNotificationElement.querySelector('.error-close').addEventListener('click', () => {
            this.hideNotification();
        });
    }
    
    /**
     * 设置全局错误监听
     */
    setupGlobalErrorHandling() {
        // 监听未捕获的错误
        window.addEventListener('error', (event) => {
            this.handleGlobalError(event.error || event.message, 'global', {
                filename: event.filename,
                lineno: event.lineno,
                colno: event.colno
            });
        });
        
        // 监听Promise rejections
        window.addEventListener('unhandledrejection', (event) => {
            this.handleGlobalError(event.reason, 'promise', {
                promise: event.promise
            });
        });
    }
    
    /**
     * 处理组件错误 - 主要入口
     */
    static handleComponentError(component, error, context = 'unknown') {
        const instance = ErrorHandler.getInstance();
        return instance.handleError(error, instance.ERROR_TYPES.COMPONENT, {
            component: component.constructor.name,
            componentId: component.id,
            context,
            state: component.getState ? component.getState() : null
        });
    }
    
    /**
     * 处理API错误
     */
    static handleAPIError(error, endpoint, requestData = null) {
        const instance = ErrorHandler.getInstance();
        return instance.handleError(error, instance.ERROR_TYPES.API, {
            endpoint,
            requestData: requestData ? JSON.stringify(requestData).substring(0, 200) : null
        });
    }
    
    /**
     * 处理存储错误
     */
    static handleStorageError(error, operation, key = null) {
        const instance = ErrorHandler.getInstance();
        return instance.handleError(error, instance.ERROR_TYPES.STORAGE, {
            operation,
            key
        });
    }
    
    /**
     * 处理验证错误
     */
    static handleValidationError(error, field, value = null) {
        const instance = ErrorHandler.getInstance();
        return instance.handleError(error, instance.ERROR_TYPES.VALIDATION, {
            field,
            value: value ? String(value).substring(0, 50) : null
        });
    }
    
    /**
     * 核心错误处理方法
     */
    handleError(error, type = this.ERROR_TYPES.UNKNOWN, metadata = {}) {
        const errorInfo = this.createErrorInfo(error, type, metadata);
        
        // 添加到错误队列
        this.addToQueue(errorInfo);
        
        // 记录错误
        this.logError(errorInfo);
        
        // 显示用户通知（如果需要）
        if (this.shouldShowNotification(errorInfo)) {
            this.showUserNotification(errorInfo);
        }
        
        // 上报错误（如果配置了）
        this.reportError(errorInfo);
        
        return errorInfo;
    }
    
    /**
     * 处理全局错误
     */
    handleGlobalError(error, source, metadata = {}) {
        return this.handleError(error, this.ERROR_TYPES.UNKNOWN, {
            source,
            global: true,
            ...metadata
        });
    }
    
    /**
     * 创建错误信息对象
     */
    createErrorInfo(error, type, metadata) {
        const errorInfo = {
            id: this.generateErrorId(),
            timestamp: new Date().toISOString(),
            type,
            level: this.determineErrorLevel(error, type, metadata),
            message: this.extractErrorMessage(error),
            stack: error && error.stack ? error.stack : null,
            userAgent: navigator.userAgent,
            url: window.location.href,
            metadata
        };
        
        return errorInfo;
    }
    
    /**
     * 提取错误消息
     */
    extractErrorMessage(error) {
        if (typeof error === 'string') {
            return error;
        }
        
        if (error && error.message) {
            return error.message;
        }
        
        if (error && error.toString) {
            return error.toString();
        }
        
        return 'Unknown error occurred';
    }
    
    /**
     * 确定错误级别
     */
    determineErrorLevel(error, type, metadata) {
        // 关键组件错误
        if (type === this.ERROR_TYPES.COMPONENT && metadata.component) {
            const criticalComponents = ['AnalyzeButton', 'AIService', 'ServiceContainer'];
            if (criticalComponents.includes(metadata.component)) {
                return this.ERROR_LEVELS.HIGH;
            }
        }
        
        // API错误
        if (type === this.ERROR_TYPES.API) {
            return this.ERROR_LEVELS.MEDIUM;
        }
        
        // 存储错误
        if (type === this.ERROR_TYPES.STORAGE) {
            return this.ERROR_LEVELS.MEDIUM;
        }
        
        // 验证错误
        if (type === this.ERROR_TYPES.VALIDATION) {
            return this.ERROR_LEVELS.LOW;
        }
        
        // 检查错误消息中的关键词
        const message = this.extractErrorMessage(error).toLowerCase();
        if (message.includes('critical') || message.includes('fatal')) {
            return this.ERROR_LEVELS.CRITICAL;
        }
        
        if (message.includes('network') || message.includes('timeout')) {
            return this.ERROR_LEVELS.MEDIUM;
        }
        
        return this.ERROR_LEVELS.LOW;
    }
    
    /**
     * 判断是否显示用户通知
     */
    shouldShowNotification(errorInfo) {
        // 高级别错误显示通知
        if ([this.ERROR_LEVELS.HIGH, this.ERROR_LEVELS.CRITICAL].includes(errorInfo.level)) {
            return true;
        }
        
        // API错误显示通知
        if (errorInfo.type === this.ERROR_TYPES.API) {
            return true;
        }
        
        // 组件初始化错误显示通知
        if (errorInfo.type === this.ERROR_TYPES.COMPONENT && 
            errorInfo.metadata.context === 'initialize') {
            return true;
        }
        
        return false;
    }
    
    /**
     * 显示用户友好的错误通知
     */
    showUserNotification(errorInfo) {
        if (!this.userNotificationElement) {
            return;
        }
        
        const message = this.getUserFriendlyMessage(errorInfo);
        const messageElement = this.userNotificationElement.querySelector('.error-message');
        
        messageElement.textContent = message;
        
        // 设置样式级别
        this.userNotificationElement.className = `error-notification ${errorInfo.level}`;
        
        // 显示通知
        setTimeout(() => {
            this.userNotificationElement.classList.remove('hidden');
        }, 100);
        
        // 自动隐藏（除非是critical级别）
        if (errorInfo.level !== this.ERROR_LEVELS.CRITICAL) {
            setTimeout(() => {
                this.hideNotification();
            }, 5000);
        }
    }
    
    /**
     * 隐藏通知
     */
    hideNotification() {
        if (this.userNotificationElement) {
            this.userNotificationElement.classList.add('hidden');
        }
    }
    
    /**
     * 获取用户友好的错误消息
     */
    getUserFriendlyMessage(errorInfo) {
        switch (errorInfo.type) {
            case this.ERROR_TYPES.API:
                return '网络请求失败，请检查网络连接或稍后重试';
            
            case this.ERROR_TYPES.STORAGE:
                return '数据保存失败，请检查浏览器设置';
            
            case this.ERROR_TYPES.COMPONENT:
                if (errorInfo.metadata.component === 'AnalyzeButton') {
                    return '分析功能暂时不可用，请刷新页面重试';
                }
                return '组件加载失败，请刷新页面重试';
            
            case this.ERROR_TYPES.VALIDATION:
                return '输入数据格式不正确，请检查后重试';
            
            default:
                return '操作失败，请稍后重试';
        }
    }
    
    /**
     * 记录错误日志
     */
    logError(errorInfo) {
        const logLevel = errorInfo.level === this.ERROR_LEVELS.CRITICAL ? 'error' : 'warn';
        console[logLevel](`[ErrorHandler:${errorInfo.type}:${errorInfo.level}]`, errorInfo);
    }
    
    /**
     * 上报错误（预留接口）
     */
    reportError(errorInfo) {
        // 这里可以实现错误上报到服务器
        // 目前只是记录到本地存储
        try {
            const key = `error_${errorInfo.id}`;
            const data = {
                ...errorInfo,
                reported: false
            };
            localStorage.setItem(key, JSON.stringify(data));
        } catch (e) {
            console.warn('[ErrorHandler] Failed to store error locally:', e);
        }
    }
    
    /**
     * 添加到错误队列
     */
    addToQueue(errorInfo) {
        this.errorQueue.unshift(errorInfo);
        
        // 保持队列大小
        if (this.errorQueue.length > this.maxQueueSize) {
            this.errorQueue = this.errorQueue.slice(0, this.maxQueueSize);
        }
    }
    
    /**
     * 生成错误ID
     */
    generateErrorId() {
        return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    /**
     * 获取实例
     */
    static getInstance() {
        if (!ErrorHandler.instance) {
            ErrorHandler.initialize();
        }
        return ErrorHandler.instance;
    }
    
    /**
     * 获取错误队列
     */
    static getErrorQueue() {
        const instance = ErrorHandler.getInstance();
        return [...instance.errorQueue];
    }
    
    /**
     * 清空错误队列
     */
    static clearErrorQueue() {
        const instance = ErrorHandler.getInstance();
        instance.errorQueue = [];
    }
    
    /**
     * 显示用户友好错误
     */
    static showUserFriendlyError(message, level = 'medium') {
        const instance = ErrorHandler.getInstance();
        const errorInfo = {
            level,
            type: 'user',
            message
        };
        instance.showUserNotification(errorInfo);
    }
}

// 初始化全局实例
ErrorHandler.instance = null;

// 导出
if (typeof window !== 'undefined') {
    window.CryptoUtils = CryptoUtils;
    window.ErrorHandler = ErrorHandler;
    // 自动初始化
    document.addEventListener('DOMContentLoaded', () => {
        ErrorHandler.initialize();
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CryptoUtils, ErrorHandler };
}