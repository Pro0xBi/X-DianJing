/**
 * AnalysisRenderer - Analysis Result UI Renderer and User Interaction Handler
 * 
 * Core Responsibilities:
 * - Result container creation and management (ensureResultContainer, createResultContainer)
 * - Preview and full result display (showResultPreview, showResultInContainer)
 * - Modal window content formatting and management (showFullModal, formatResultForModal)
 * - User interaction handling (copy, expand, close, retry)
 * - Error UI display (displayError)
 * 
 * Inherits: BaseComponent  
 * Dependencies: ComponentContext, globalModal, parent(AnalyzeManager)
 * Lines: ~400 lines
 */
class AnalysisRenderer extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[AnalysisRenderer] ComponentContext is required');
        }
        
        this.context = config.context;
        this.parent = config.parent;
        
        // === UI-related properties migrated from AnalyzeManager ===
        this.resultContainer = config.resultContainer;
        this.globalModal = config.globalModal;
        this.showInModal = config.showInModal || false;
        this.parentId = config.parentId;
    }
    
    /**
     * Create elements - Manager component doesn't need DOM elements, but renderer does
     */
    createElements() {
        // Renderer component needs to ensure result container exists
        this.ensureResultContainer();
    }
    
    /**
     * Ensure result container exists
     */
    ensureResultContainer() {
        if (!this.resultContainer) {
            this.resultContainer = this.createResultContainer();
        }
    }
    
    /**
     * Create result container - replicating V1 logic with logo
     */
    createResultContainer() {
        const container = document.createElement('div');
        container.className = 'analyze-result-container';
        container.style.display = 'none';

        const logoContainer = document.createElement('div');
        logoContainer.className = 'result-logo-container';
        logoContainer.title = 'AI Assistant';
        
        const logoImg = document.createElement('img');
        logoImg.src = chrome.runtime.getURL('icons/icon48.png');
        logoImg.className = 'result-logo';
        logoContainer.appendChild(logoImg);

        container.appendChild(logoContainer);
        return container;
    }
    
    /**
     * Show result preview - replicating V1 preview logic
     */
    showResultPreview(result, tweetData) {
        if (!this.resultContainer) {
            console.error('[AnalysisRenderer] No result container available for preview');
            return;
        }

        try {
            // Creating result preview
            
            // Clear existing content
            this.clearResults();
            
            const previewTextElement = document.createElement('div');
            previewTextElement.className = 'ai-result-preview-text';
            
            // First process markdown and sanitize, then extract plain text for safe truncation
            let previewText;
            if (typeof DOMPurify !== 'undefined' && typeof window.SimpleMarkdown !== 'undefined' && typeof window.SimpleMarkdown.parse === 'function') {
                try {
                    // Process full result first to avoid breaking markdown structure
                    const dirtyHtml = window.SimpleMarkdown.parse(result);
                    const sanitizedHtml = DOMPurify.sanitize(dirtyHtml);
                    
                    // Create temporary element to extract plain text
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = sanitizedHtml;
                    const plainText = tempDiv.textContent || tempDiv.innerText || '';
                    
                    // Now safely truncate the plain text
                    previewText = plainText.length > 10 ? plainText.substring(0, 10) + '...' : plainText;
                    previewTextElement.textContent = previewText;
                } catch (e) {
                    console.error('[AnalysisRenderer] Error parsing Markdown for preview:', e);
                    // Fallback to simple text truncation
                    previewText = result.length > 10 ? result.substring(0, 10) + '...' : result;
                    previewTextElement.textContent = previewText;
                }
            } else {
                console.warn('[AnalysisRenderer] DOMPurify or SimpleMarkdown not available for preview rendering.');
                previewText = result.length > 10 ? result.substring(0, 10) + '...' : result;
                previewTextElement.textContent = previewText;
            }
            
            this.resultContainer.appendChild(previewTextElement);

            // Create "View Full Result" button
            const viewMoreButton = document.createElement('button');
            viewMoreButton.textContent = '查看完整结果';
            viewMoreButton.className = 'view-full-result-button';
            viewMoreButton.addEventListener('click', () => {
                this.showFullModal(result, tweetData, this.parent?.mode);
            });
            this.resultContainer.appendChild(viewMoreButton);

            // Show container
            this.resultContainer.style.display = '';
            this.resultContainer.classList.add('visible');
            
            // Preview displayed
            
        } catch (error) {
            this.handleError(error, 'showResultPreview', true);
            this.displayError('Failed to display analysis preview');
        }
    }
    
    /**
     * Create result element
     */
    createResultElement(result, tweetData) {
        const container = document.createElement('div');
        container.className = 'analysis-result';
        
        // Use DOMPurify and SimpleMarkdown to process result
        let processedContent = result;
        
        if (typeof DOMPurify !== 'undefined' && typeof window.SimpleMarkdown !== 'undefined') {
            try {
                const markdownHtml = window.SimpleMarkdown.parse(result);
                processedContent = DOMPurify.sanitize(markdownHtml);
            } catch (error) {
                console.warn('[AnalysisRenderer] Failed to process markdown:', error);
                processedContent = DOMPurify.sanitize(result);
            }
        }
        
        container.innerHTML = `
            <div class="result-header">
                <h4>分析结果</h4>
                <button class="result-expand-btn" type="button">展开详情</button>
            </div>
            <div class="result-content">${processedContent}</div>
            <div class="result-actions">
                <button class="result-close-btn" type="button">关闭</button>
            </div>
        `;
        
        // Bind result interaction events
        this.bindResultEvents(container, result, tweetData);
        
        return container;
    }
    
    /**
     * Bind result interaction events
     */
    bindResultEvents(container, result, tweetData) {
        // Expand details
        const expandBtn = container.querySelector('.result-expand-btn');
        if (expandBtn) {
            expandBtn.addEventListener('click', () => {
                this.showFullModal(result, tweetData, this.parent?.mode);
            });
        }
        
        
        // Close result
        const closeBtn = container.querySelector('.result-close-btn');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                this.clearResults();
            });
        }
    }
    
    /**
     * Show full modal - replicating V1 logic
     */
    showFullModal(resultText, originalTweetData, currentAnalysisType) {
        const esc = typeof escapeHtml === 'function' ? escapeHtml : (text) => text;

        let finalModalContent;
        if (typeof DOMPurify !== 'undefined' && typeof window.SimpleMarkdown !== 'undefined' && typeof window.SimpleMarkdown.parse === 'function') {
            try {
                const dirtyHtml = window.SimpleMarkdown.parse(resultText);
                finalModalContent = DOMPurify.sanitize(dirtyHtml);
            } catch (e) {
                console.error('[AnalysisRenderer] Error parsing Markdown or sanitizing HTML for modal:', e);
                const fallbackAiText = esc(resultText);
                finalModalContent = `<p><i>AI结果解析或净化出错，显示原始文本:</i></p><pre style="white-space: pre-wrap; word-wrap: break-word;">${fallbackAiText}</pre>`;
            }
        } else {
            console.warn('[AnalysisRenderer] DOMPurify or SimpleMarkdown not available for modal rendering.');
            const safeResultText = esc(resultText);
            finalModalContent = `<p><i>警告: Markdown处理或净化工具不可用。</i></p><pre style="white-space: pre-wrap; word-wrap: break-word;">${safeResultText}</pre>`;
        }

        if (this.globalModal && 
            typeof this.globalModal.setContent === 'function' && 
            typeof this.globalModal.show === 'function') {
            
            this.globalModal.setContent(finalModalContent); // Only AI result is set
            this.globalModal.show();
            // Modal displayed
        } else {
            console.error("[AnalysisRenderer] Global modal not available or setContent/show not functions.");
            // Fallback: if no modal, show full content in container
            this.showResultInContainer(resultText, originalTweetData);
        }
    }
    
    /**
     * Show result in container - fallback display full content (when modal is unavailable)
     */
    showResultInContainer(result, tweetData) {
        if (!this.resultContainer) {
            console.error('[AnalysisRenderer] No result container available');
            return;
        }
        
        try {
            
            // Clear existing content
            this.clearResults();
            
            // Create result content
            const resultElement = this.createResultElement(result, tweetData);
            
            // Add to container
            this.resultContainer.appendChild(resultElement);
            this.resultContainer.style.display = '';
            this.resultContainer.classList.add('visible');
            
            // Scroll to result position
            this.scrollToResult();
            
        } catch (error) {
            this.handleError(error, 'showResultInContainer', true);
            this.displayError('Failed to display analysis result');
        }
    }
    
    /**
     * Display error - migrated from AnalyzeManager, modified retry button callback
     */
    displayError(message) {
        if (this.resultContainer) {
            this.clearResults();
            
            const errorElement = document.createElement('div');
            errorElement.className = 'analysis-error';
            errorElement.innerHTML = `
                <div class="error-content">
                    <div class="error-icon">⚠️</div>
                    <div class="error-message">${message}</div>
                    <button class="error-retry-btn" type="button">重试</button>
                </div>
            `;
            
            // Bind retry event - call parent component's retry method
            const retryBtn = errorElement.querySelector('.error-retry-btn');
            if (retryBtn) {
                retryBtn.addEventListener('click', () => {
                    if (this.parent && typeof this.parent.retryAnalysis === 'function') {
                        this.parent.retryAnalysis();
                    }
                });
            }
            
            this.resultContainer.appendChild(errorElement);
            this.resultContainer.style.display = '';
        }
    }
    
    /**
     * Clear results
     */
    clearResults() {
        if (this.resultContainer) {
            while (this.resultContainer.firstChild) {
                this.resultContainer.removeChild(this.resultContainer.firstChild);
            }
            this.resultContainer.style.display = 'none';
        }
    }
    
    /**
     * Scroll to result
     */
    scrollToResult() {
        if (this.resultContainer) {
            this.resultContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
    
    
    /**
     * Select result text
     */
    selectResultText() {
        const resultContent = this.resultContainer?.querySelector('.result-content');
        if (resultContent) {
            const range = document.createRange();
            range.selectNodeContents(resultContent);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
        }
    }
    
    /**
     * Lifecycle management - cleanup before destroy
     */
    beforeDestroy() {
        // Clear results
        this.clearResults();
        
        // Clean references
        this.resultContainer = null;
        this.globalModal = null;
        this.parent = null;
        
    }
}

// Export component
if (typeof window !== 'undefined') {
    window.AnalysisRenderer = AnalysisRenderer;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AnalysisRenderer;
}