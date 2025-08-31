/**
 * Core Utilities Bundle
 * 
 * This file combines commonly used utility functions to optimize loading performance.
 * 
 * Included modules:
 * - domUtils.js - HTML escaping functions
 * - SimpleMarkdown.js - Markdown parsing
 * - themeUtils.js - Theme management utilities
 * 
 * Generated from file consolidation optimization
 */

// =============================================================================
// DOM Utilities (from domUtils.js)
// =============================================================================

/**
 * Escapes HTML special characters in a string to prevent XSS.
 * @param {string} unsafe The string to escape.
 * @returns {string} The escaped string.
 */
function escapeHtml(unsafe) {
    if (typeof unsafe !== 'string') {
        // Handles null, undefined, numbers, booleans, etc., by converting them to a string first or returning empty for null/undefined.
        // It's safer to ensure it's a string, or to decide how to handle non-strings explicitly.
        if (unsafe === null || typeof unsafe === 'undefined') {
            return '';
        }
        unsafe = String(unsafe);
    }
    return unsafe
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}

// =============================================================================
// Simple Markdown Parser (from SimpleMarkdown.js)
// =============================================================================

/**
 * 简单的 Markdown 解析器
 * 支持基本的 Markdown 语法：标题、列表、表格等
 */
class SimpleMarkdown {
    /**
     * 解析 Markdown 文本
     * @param {string} text - 要解析的 Markdown 文本
     * @returns {string} 解析后的 HTML
     */
    static parse(text) {
        // 1. 首先处理表格 (保持独立逻辑)
        text = this.parseTables(text);
        
        // 2. 处理水平分割线 (新增)
        text = text.replace(/^\s*([-*_]){3,}\s*$/gm, '<hr class="markdown-hr">');

        // 3. 处理标题 (确保匹配行首)
        text = text.replace(/^### (.*?)$/gm, '<h3 class="markdown-h3">$1</h3>'); 
        text = text.replace(/^#### (.*?)$/gm, '<h4 class="markdown-h4">$1</h4>'); 
        
        // 4. 处理粗体 (可以在块级元素处理后进行，但放在这里也行，只要后续段落逻辑正确)
        text = text.replace(/\*\*(.*?)\*\*/g, '<strong class="markdown-strong">$1</strong>');
        
        // 5. 处理无序列表 (确保匹配行首，并改进包裹逻辑)
        text = text.replace(/^- (.*?)$/gm, 'LIST_ITEM_MARKER$1END_LIST_ITEM'); 
        
        let listItems = [];
        let inList = false;
        let processedText = '';
        const linesForList = text.split('\n');
        for (let i = 0; i < linesForList.length; i++) {
            let line = linesForList[i];
            if (line.includes('LIST_ITEM_MARKER')) {
                if (!inList) {
                    inList = true;
                    listItems = []; // Start a new list
                }
                const itemContent = line.substring(line.indexOf('LIST_ITEM_MARKER') + 'LIST_ITEM_MARKER'.length, line.indexOf('END_LIST_ITEM'));
                listItems.push(`<li class="markdown-li">${itemContent}</li>`);
            } else {
                if (inList) {
                    // End of list detected
                    processedText += '<ul class="markdown-ul">\n' + listItems.join('\n') + '\n</ul>\n';
                    inList = false;
                    listItems = [];
                }
                processedText += line + (i < linesForList.length - 1 ? '\n' : ''); // Add non-list line
            }
        }
        // Handle list ending at the end of the file
        if (inList) {
             processedText += '<ul class="markdown-ul">\n' + listItems.join('\n') + '\n</ul>';
        }
        text = processedText;

        // 6. 处理段落 - 关键改进：避免包裹已处理的块级元素
        processedText = '';
        const blocks = text.split('\n\n'); // 按双换行分割成块
        for (let i = 0; i < blocks.length; i++) {
            let block = blocks[i].trim();
            if (!block) continue; // 跳过空块

            if (/^<(h[34]|ul|table|hr)/.test(block)) {
                processedText += block;
            } else {
                processedText += '<p class="markdown-p">' + block.replace(/\n/g, '<br>') + '</p>';
            }
            if (i < blocks.length - 1) {
                processedText += '\n\n'; 
            }
        }
        text = processedText;

        // 7. 移除可能产生的空 P 标签 (保留)
        text = text.replace(/<p class="markdown-p">\s*<\/p>/g, '');
        
        // 8. 清理首尾空格 (保留)
        return text.trim();
    }
    
    /**
     * 解析表格
     * @param {string} text - 包含表格的文本
     * @returns {string} 解析后的 HTML
     */
    static parseTables(text) {
        const lines = text.split('\n');
        let inTable = false;
        let tableContent = '';
        let result = '';
        
        for (let line of lines) {
            line = line.trim(); // Trim the line first
            if (line.startsWith('|') && line.endsWith('|')) { // Ensure it's a proper table row
                if (/^\|[- :\s|]+\|$/.test(line)) continue;

                if (!inTable) {
                    inTable = true;
                    tableContent = '<table class="markdown-table">\n<tbody class="markdown-tbody">\n'; // Add tbody and classes
                }
                
                const cells = line.split('|')
                    .slice(1, -1) // Remove the first and last empty strings from split
                    .map(cell => cell.trim());
                
                tableContent += '<tr class="markdown-tr">\n'; // Add class
                cells.forEach(cell => {
                    tableContent += `<td class="markdown-td">${cell}</td>\n`; // Add class
                });
                tableContent += '</tr>\n';
            } else {
                if (inTable) {
                    inTable = false;
                    tableContent += '</tbody>\n</table>\n'; // Close tbody
                    result += tableContent;
                    tableContent = '';
                }
                result += line + '\n'; // Append non-table lines
            }
        }
        
        // Handle table ending at the end of the file
        if (inTable) {
            result += tableContent + '</tbody>\n</table>\n'; // Close tbody
        }
        
        // Return result without extra newline at the end if added
        return result.trim(); 
    }
}

window.SimpleMarkdown = SimpleMarkdown; 

// =============================================================================
// Theme Utilities (from themeUtils.js)
// =============================================================================

(() => {
  // Helper function to apply the final theme class to the document root
  const applyFinalTheme = (theme) => {
    // Ensure we are targeting the correct document's root element
    const docElement = document.documentElement;
    if (!docElement) {
        console.error('[ThemeUtils] Cannot find document.documentElement');
        return;
    }
    docElement.classList.remove('theme-light', 'theme-dark');
    if (theme === 'dark') {
      docElement.classList.add('theme-dark');
    } else {
      docElement.classList.add('theme-light');
    }
 

  };

  // Determines the final theme based on user choice and system preference
  const determineTheme = (userChoice) => {
    // Check system preference
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    let finalTheme = 'light'; // Default to light

    if (userChoice === 'dark') {
      finalTheme = 'dark';
    } else if (userChoice === 'light') {
      finalTheme = 'light';
    } else { // 'system' or null/undefined
      finalTheme = prefersDark ? 'dark' : 'light';
    }
    return finalTheme;
  };

  // --- Expose functions on the window object --- 
  // We attach it to window so scripts loaded later in different contexts (popup, options, content)
  // can access these utility functions.
  window.themeUtils = {
    applyFinalTheme,
    determineTheme,
    // We can add the determineAndApplyTheme convenience function here too
    determineAndApplyTheme: (userChoice) => {
        const finalTheme = determineTheme(userChoice);
        applyFinalTheme(finalTheme);
    }
  };

  console.log('[ThemeUtils] Theme utilities initialized and attached to window.themeUtils');

})(); // Immediately Invoked Function Expression (IIFE) to avoid polluting global scope further