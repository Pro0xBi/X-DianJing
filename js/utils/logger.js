/**
 * Production-aware logging utility
 * 生产环境感知的日志工具
 */

// Check if we're in production environment
const isProduction = () => {
    // Chrome extension environment detection
    if (typeof chrome !== 'undefined' && chrome.runtime) {
        // Check if we're loaded as unpacked extension (development)
        try {
            const manifest = chrome.runtime.getManifest();
            // In development mode, check for update_url absence (unpacked extensions don't have this)
            // and the extension URL pattern
            const extensionUrl = chrome.runtime.getURL('');
            const isUnpacked = !manifest.update_url && extensionUrl.startsWith('chrome-extension://');
            return !isUnpacked; // Return true for production (packed extension)
        } catch (e) {
            return true; // Assume production if we can't detect
        }
    }
    
    // Fallback: check for common production indicators
    return location.hostname !== 'localhost' && 
           location.hostname !== '127.0.0.1' &&
           !location.hostname.includes('dev');
};

const PRODUCTION_MODE = isProduction();

/**
 * Logger with production awareness
 */
class Logger {
    constructor(prefix = '') {
        this.prefix = prefix ? `[${prefix}] ` : '';
    }
    
    log(...args) {
        if (!PRODUCTION_MODE) {
            console.log(this.prefix + args[0], ...args.slice(1));
        }
    }
    
    info(...args) {
        if (!PRODUCTION_MODE) {
            console.info(this.prefix + args[0], ...args.slice(1));
        }
    }
    
    debug(...args) {
        if (!PRODUCTION_MODE) {
            console.debug(this.prefix + args[0], ...args.slice(1));
        }
    }
    
    warn(...args) {
        // Always show warnings
        console.warn(this.prefix + args[0], ...args.slice(1));
    }
    
    error(...args) {
        // Always show errors
        console.error(this.prefix + args[0], ...args.slice(1));
    }
}

// Global logger instance
const logger = new Logger();

// Create prefixed loggers for specific modules
const createLogger = (prefix) => new Logger(prefix);

// Export for use
if (typeof window !== 'undefined') {
    window.logger = logger;
    window.createLogger = createLogger;
    
    // Also expose production mode flag for conditional logic
    window.PRODUCTION_MODE = PRODUCTION_MODE;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { logger, createLogger, PRODUCTION_MODE };
}