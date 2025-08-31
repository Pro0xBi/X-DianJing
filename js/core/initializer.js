// vscode/twitter_comment/content/core/initializer.js


// Moved Global Variables & Constants from content.js
let enhancedDataExtractor = null;
let componentFactory = null;
let markerComponent = null;
let eventManager = null;
let serviceContainer = null; // Added for ServiceContainer instance
let aiService = null;

const SELECTORS = {
    TWEET: 'article[data-testid="tweet"]',
    TWEET_TEXT: '[data-testid="tweetText"]',
    USER_NAME: '[data-testid="User-Name"]',
    TIME: 'time',
    REPLY_COUNT: '[data-testid="reply"]',
    RETWEET_COUNT: '[data-testid="retweet"]',
    LIKE_COUNT: '[data-testid="like"]',
    VIEW_COUNT: 'a[href*="/analytics"]'
};

// SELECTORS validation handled in createMarker()

// Refactored Helper Functions for initializeApplication
// Helper function to wait for page load
async function waitForPageLoad() {
    if (document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
    }
}

// Helper function to validate core services
function validateCoreServices() {
    if (!eventManager || !componentFactory || !serviceContainer) {
        throw new Error('Core service creation failed (EventManager, ComponentFactory, or ServiceContainer).');
    }
}

// Helper function to validate required services
function validateRequiredServices() {
    const requiredServices = [
        'eventManager', 'SELECTORS', 'aiService', 'componentFactory',
        'enhancedDataExtractor',
        'rolesConfig', 'defaultRoleID', 'analyzeButtonConstants'
    ];
    
    const missingServices = requiredServices.filter(serviceName => {
        if (!serviceContainer || typeof serviceContainer.has !== 'function') {
            console.error('[Initializer::App] ServiceContainer or serviceContainer.has method is not available for checks.');
            return true;
        }
        return !serviceContainer.has(serviceName);
    });
    
    if (missingServices.length > 0) {
        console.error('[Initializer::App] FATAL: Still missing required class definitions after createMarker():', missingServices);
        throw new Error(`Initialization failed: Missing required classes after createMarker() - ${missingServices.join(', ')}`);
    }
}

// Helper function to setup StateManager
async function setupStateManager() {
    if (!window.stateManagerApiTemp) {
        console.warn('[Initializer::App] stateManagerApiTemp not found on window. StateManager setup skipped.');
        return;
    }
    
    serviceContainer.register('stateManager', window.stateManagerApiTemp);
    delete window.stateManagerApiTemp;
    
    const stateManagerInstance = serviceContainer.get('stateManager');
    const eventManagerForSM = serviceContainer.get('eventManager');
    
    if (stateManagerInstance && typeof stateManagerInstance.setEventManager === 'function' && eventManagerForSM) {
        stateManagerInstance.setEventManager(eventManagerForSM);
        if (typeof stateManagerInstance.initialize === 'function') {
            await stateManagerInstance.initialize();
        }
    } else {
        console.warn('[Initializer::App] Could not inject EventManager into StateManager or initialize it.');
    }
    
    if (!serviceContainer.has('stateManager')) {
        throw new Error('StateManager was not successfully registered in ServiceContainer after its setup block.');
    }
}

// Helper function to setup ApiConfigManager
function setupApiConfigManager() {
    if (!window.ApiConfigManager) {
        console.warn('[Initializer::App] ApiConfigManager not found on window. Setup skipped.');
        return;
    }
    
    // ApiConfigManager is already an instance, not a constructor
    const apiConfigManagerInstance = window.ApiConfigManager;
    serviceContainer.register('apiConfigManager', apiConfigManagerInstance);
    // ApiConfigManager registered successfully
    
    const eventManagerForACM = serviceContainer.get('eventManager');
    
    if (apiConfigManagerInstance && typeof apiConfigManagerInstance.setEventManager === 'function' && eventManagerForACM) {
        apiConfigManagerInstance.setEventManager(eventManagerForACM);
    } else {
        console.warn('[Initializer::App] Could not inject EventManager into ApiConfigManager.');
    }
    
    if (!serviceContainer.has('apiConfigManager')) {
        throw new Error('ApiConfigManager was not successfully registered in ServiceContainer after its setup block.');
    }
}

// Helper function to setup MessageHandler
function setupMessageHandler() {
    if (!window.setMessageHandlerDependencies || typeof window.setMessageHandlerDependencies !== 'function') {
        console.warn('[Initializer::App] setMessageHandlerDependencies function not found on window. Cannot inject dependencies into MessageHandler.');
        return;
    }
    
    const eventManagerForMH = serviceContainer.get('eventManager');
    const apiConfigManagerForMH = serviceContainer.get('apiConfigManager');
    const stateManagerForMH = serviceContainer.get('stateManager');
    
    if (eventManagerForMH && apiConfigManagerForMH && stateManagerForMH) {
        window.setMessageHandlerDependencies(eventManagerForMH, apiConfigManagerForMH, stateManagerForMH);
        delete window.setMessageHandlerDependencies;
    } else {
        console.warn('[Initializer::App] Could not retrieve all necessary dependencies (EM, ACM, SM) for MessageHandler.');
    }
}

// Helper function to initialize data services
async function initializeDataServices() {
    // Initialize Data Extractor
    initializeDataExtractor();
    if (!enhancedDataExtractor) {
        throw new Error('Data extractor initialization failed.');
    }
    
    
    // Initialize AIService
    const aiServiceInstance = await initializeAIService();
    if (!aiServiceInstance) {
        throw new Error('AIService initialization failed.');
    }
}

// Helper function to create success result
function createSuccessResult() {
    return {
        success: true,
        eventManager: eventManager,
        serviceContainer: serviceContainer,
        markerComponent: markerComponent,
        enhancedDataExtractor: enhancedDataExtractor,
        componentFactory: componentFactory,
        aiService: aiService
    };
}

// Helper function to create error result
function createErrorResult(error) {
    return {
        success: false,
        error: error,
        eventManager: typeof eventManager !== 'undefined' ? eventManager : null,
        serviceContainer: typeof serviceContainer !== 'undefined' ? serviceContainer : null,
        markerComponent: typeof markerComponent !== 'undefined' ? markerComponent : null,
        enhancedDataExtractor: typeof enhancedDataExtractor !== 'undefined' ? enhancedDataExtractor : null,
        componentFactory: typeof componentFactory !== 'undefined' ? componentFactory : null,
        aiService: typeof aiService !== 'undefined' ? aiService : null
    };
}

// Moved Helper Initialization Functions from content.js
// Helper function to apply theme to DOM
function applyThemeToDOM(theme) {
    try {
        const docElement = document.documentElement;
        if (!docElement) {
            console.error('[Initializer::Theme] documentElement not available');
            return;
        }
        
        // Remove existing theme classes
        docElement.classList.remove('theme-light', 'theme-dark');
        
        // Apply new theme class
        if (theme === 'dark') {
            docElement.classList.add('theme-dark');
        } else {
            docElement.classList.add('theme-light');
        }
        
    } catch (error) {
        console.error('[Initializer::Theme] Error applying theme to DOM:', error);
    }
}

async function initializeStyles() {
    try {
        const darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        
        // Listener for theme changes - apply to DOM and publish events
        // Use addEventListener instead of deprecated addListener
        if (darkModeMediaQuery.addEventListener) {
            darkModeMediaQuery.addEventListener('change', (e) => {
            const newTheme = e.matches ? 'dark' : 'light';
            
            // Apply theme to DOM immediately
            applyThemeToDOM(newTheme);
            
            // Update storage with new system preference
            chrome.storage.sync.set({ userTheme: newTheme }, () => {
                if (!chrome.runtime.lastError) {
                    // Theme preference updated silently
                }
            });
            
            // Notify components about theme change
            if (eventManager && typeof eventManager.publish === 'function') {
                eventManager.publish('theme:changed', { theme: newTheme });
            }

            // Publish system theme change event if other components need real-time updates
            if (eventManager && typeof eventManager.publish === 'function') {
                eventManager.publish('systemTheme:changed', { systemTheme: newTheme });
            }
            });
        } else if (darkModeMediaQuery.addListener) {
            // Fallback to deprecated addListener for compatibility
            darkModeMediaQuery.addListener((e) => {
                const newTheme = e.matches ? 'dark' : 'light';
                applyThemeToDOM(newTheme);
                chrome.storage.sync.set({ userTheme: newTheme }, () => {
                    if (!chrome.runtime.lastError) {
                        // Theme preference updated silently
                    }
                });
                if (eventManager && typeof eventManager.publish === 'function') {
                    eventManager.publish('theme:changed', { theme: newTheme });
                    eventManager.publish('systemTheme:changed', { systemTheme: newTheme });
                }
            });
        }

        // Check if userTheme already exists in storage and apply theme to DOM
        chrome.storage.sync.get('userTheme', (data) => {
            if (chrome.runtime.lastError) {
                console.warn('[Initializer::Styles] Failed to read theme from storage:', chrome.runtime.lastError.message);
                // Fallback: apply system theme directly
                const fallbackTheme = darkModeMediaQuery.matches ? 'dark' : 'light';
                applyThemeToDOM(fallbackTheme);
                return;
            }

            let currentTheme;
            // Only set initial theme if it doesn't exist yet
            if (data.userTheme === undefined) {
                currentTheme = darkModeMediaQuery.matches ? 'dark' : 'light';
                chrome.storage.sync.set({ userTheme: currentTheme }, () => {
                    if (chrome.runtime.lastError) {
                        console.warn('[Initializer::Styles] Failed to save initial theme to storage:', chrome.runtime.lastError.message);
                    } else {
                    }
                });
            } else {
                currentTheme = data.userTheme;
            }
            
            // Apply theme to DOM - this is the key fix!
            applyThemeToDOM(currentTheme);
        });
        // Function no longer needs to return anything
        // return styleManager;
    } catch(error) {
        console.error('[Initializer::Styles] Error initializing style manager:', error);
        // return null;
    }
}

function initializeDataExtractor() {
    try {
        // Dependency Check for ServiceContainer
        if (!serviceContainer) {
            console.error('[Initializer::DataExtractor] Error: ServiceContainer instance not available. Ensure createMarker (or equivalent) has run and initialized it.');
            throw new Error('ServiceContainer instance required for EnhancedDataExtractor');
        }

        // Get EnhancedDataExtractor instance from ServiceContainer
        const localEnhancedDataExtractor = serviceContainer.get('enhancedDataExtractor'); // Use a local var first

        if (!localEnhancedDataExtractor) {
             // This implies registration failed or the service wasn't found.
             console.error('[Initializer::DataExtractor] Failed to get EnhancedDataExtractor instance from ServiceContainer. Was it registered?');
             throw new Error('Failed to get EnhancedDataExtractor instance from ServiceContainer');
        }
        
        enhancedDataExtractor = localEnhancedDataExtractor; // Assign to module-scoped variable

        return enhancedDataExtractor;
    } catch (error) {
        console.error('[Initializer::DataExtractor] Error initializing EnhancedDataExtractor:', error); // Clarify error source
        return null; 
    }
}

async function initializeAIService() {
    try {
        // Dependency Check for EventManager (should be initialized before this)
        // This check might become redundant if serviceContainer handles dependency resolution correctly.
        if (!eventManager) {
            console.error('[Initializer::AIService] Error: EventManager instance not available. Ensure createMarker runs first and serviceContainer is initialized with it.');
            throw new Error('EventManager instance required for AIService, and should be available via ServiceContainer');
        }
        
        // Dependency Check for ServiceContainer
        if (!serviceContainer) {
            console.error('[Initializer::AIService] Error: ServiceContainer instance not available.');
            throw new Error('ServiceContainer instance required for AIService');
        }

        // Get and initialize AIService instance from ServiceContainer
        // The serviceContainer.initialize method should handle instantiation, dependency injection (eventManager),
        // and calling the service's own .initialize() method.
        const localAiServiceInstance = await serviceContainer.initialize('aiService');

        if (!localAiServiceInstance) {
            throw new Error('Failed to get or initialize AIService instance from ServiceContainer');
        }

        // Assign to the module-scoped variable `aiService`
        aiService = localAiServiceInstance;


        // Service registration handled by ServiceContainer

        return aiService;
    } catch (error) {
        console.error('[Initializer::AIService] Initialization failed:', error); // Keep error
        throw error; // Re-throw to be caught by initializeApplication
    }
}

function createMarker() {
    try {
        // 1. Initialize Event Manager
        if (!EventManager) { // Assume EventManager is globally available due to script load order
            console.error('[Initializer::Marker] Error: EventManager class not found. Check script load order and class definition.');
            throw new Error('EventManager class not found');
        }
        eventManager = new EventManager(); // Use direct constructor

        // 1.1 Initialize Service Container (using simplified version)
        if (!SimpleServiceContainer) { // Use simplified version
            console.error('[Initializer::Marker] Error: SimpleServiceContainer class not found. Check script load order and class definition.');
            throw new Error('SimpleServiceContainer class not found');
        }
        serviceContainer = new SimpleServiceContainer(eventManager); 

        if (typeof DOMPurify !== 'undefined') {
            DOMPurify.setConfig({
                USE_PROFILES: {html: true}, // Ensure HTML profile is used
                // ADD_TAGS: ['table', 'thead', 'tbody', 'tr', 'th', 'td'], // Example: Allow table elements if your Markdown outputs them
                // ADD_ATTR: ['align'], // Example: Allow 'align' attribute for tables if needed
                // FORBID_TAGS: ['style'], // Example: Explicitly forbid style tags
                // FORBID_ATTR: ['onerror', 'onload'] // Example: Explicitly forbid common XSS vectors in attributes (though defaults are good)
            });
        } else {
            console.warn('[Initializer::Marker] DOMPurify library not found. HTML sanitization will not be available.');
        }

        // Register roles configuration

        if (typeof ROLES_CONFIG !== 'undefined' && Array.isArray(ROLES_CONFIG) && ROLES_CONFIG.length > 0 && typeof DEFAULT_ROLE_ID === 'string' && DEFAULT_ROLE_ID.trim() !== '') {
            serviceContainer.register('rolesConfig', ROLES_CONFIG);
            serviceContainer.register('defaultRoleID', DEFAULT_ROLE_ID);
        } else {
            console.error('[Initializer::Marker] FATAL: ROLES_CONFIG or DEFAULT_ROLE_ID not available or invalid. Check rolesConfig.js load order and definitions.');
            console.error('[Initializer::Marker] ROLES_CONFIG Type:', typeof ROLES_CONFIG, 'Is Array:', Array.isArray(ROLES_CONFIG), 'Length:', ROLES_CONFIG ? ROLES_CONFIG.length : 'N/A');
            console.error('[Initializer::Marker] DEFAULT_ROLE_ID Type:', typeof DEFAULT_ROLE_ID, 'Value:', DEFAULT_ROLE_ID);
            throw new Error('ROLES_CONFIG or DEFAULT_ROLE_ID not available. This is required for role selection functionality.');
        }

        // Register analyze button constants
        if (typeof ANALYZE_BUTTON_CONSTANTS !== 'undefined') {
            serviceContainer.register('analyzeButtonConstants', ANALYZE_BUTTON_CONSTANTS);
        } else {
            console.error('[Initializer::Marker] FATAL: ANALYZE_BUTTON_CONSTANTS not available. Check analyze-button-constants.js load order and definitions.');
        }

        // 1.2 Register SELECTORS with ServiceContainer
        if (typeof SELECTORS === 'object' && SELECTORS !== null) {
            serviceContainer.register('SELECTORS', SELECTORS);
        } else {
            console.error('[Initializer::Marker] FATAL: SELECTORS constant is not defined correctly, cannot register with ServiceContainer.'); // Keep error
        }

        // 1.3 Register AIService with ServiceContainer (simplified)
        if (typeof AIService === 'function') {
            serviceContainer.register('aiService', AIService, {
                dependencies: [
                    'eventManager',
                    'rolesConfig', 
                    'defaultRoleID',
                    'apiConfigManager'
                ]
            });
        } else {
            console.error('[Initializer::Marker] FATAL: AIService class not found, cannot register with ServiceContainer. Check script load order and class definition.');
            throw new Error('AIService class not found. This is a fatal error that prevents proper application initialization.');
        }

        if (typeof SimpleUIComponentFactory === 'function') {
            serviceContainer.register('componentFactory', SimpleUIComponentFactory);
        } else {
            console.error('[Initializer] FATAL: SimpleUIComponentFactory class not found. Check script load order in manifest.json.');
            throw new Error('SimpleUIComponentFactory class not found');
        }
        
        // ADD EnhancedDataExtractor REGISTRATION HERE (simplified):
        if (typeof EnhancedDataExtractor === 'function') {
            serviceContainer.register('enhancedDataExtractor', EnhancedDataExtractor);
        } else {
            console.error('[Initializer::Marker] FATAL: EnhancedDataExtractor class not found, cannot register with ServiceContainer. Check script load order and class definition.');
            throw new Error('EnhancedDataExtractor class not found. This is a fatal error.');
        }
        
        // Get Component Factory instance from ServiceContainer
        componentFactory = serviceContainer.get('componentFactory');
        if (!componentFactory) {
            console.error('[Initializer] FATAL: Failed to get ComponentFactory instance from ServiceContainer.');
            throw new Error('Failed to get ComponentFactory from ServiceContainer');
        }

        // 3. Register Components (with checks)
        const componentsToRegister = {
            'marker': MarkerComponent,
            'author': AuthorComponent,
            'tab': TabComponent,
            'roleSelector': RoleSelector,
            'analyzeButton': AnalyzeButton,
            'customPromptEditor': CustomPromptEditor,
            'backgroundInfo': BackgroundInfo,
            'roleButton': RoleButton,
            'modal': ModalComponent,
            // Add Tab sub-components
            'tabList': TabListComponent,
            'tabButton': TabButtonComponent,
            'tabPanel': TabPanelComponent,
            // CardFactory is a factory itself, not usually registered as a UI component
            // MetricsSection might not be a standard UIComponent, handle separately if needed
        };
        for (const [name, compClass] of Object.entries(componentsToRegister)) {
            if (compClass) {
                componentFactory.registerComponent(name, compClass);
                
            } else {
                console.error(`[Initializer::Marker] FATAL: Component class not found for registration: ${name}. This is required for proper application functionality.`);
                throw new Error(`Component class ${name} not found. All required components must be available.`);
            }
        }

        // 4. MarkerComponent creation moved to createMarkerComponent() 
        // (will be called after ComponentContext is available)
        console.log('[Initializer] MarkerComponent creation deferred to initialization phase');

        // 6. Register Component Factory with Event Manager (simplified - removed service registration)
        // eventManager.registerService('componentFactory', componentFactory); // No longer needed

        // ModalComponent requires ComponentContext, so creation is moved to createGlobalModal()
        console.log('[Initializer] Global Modal creation deferred to initialization phase');


        // Register CUSTOM_PROMPT_CONSTANTS (newly added)
        // New implementation: call global function getTwitterCustomPromptConstants()
        if (typeof getTwitterCustomPromptConstants === 'function') {
            const customConstants = getTwitterCustomPromptConstants();
            if (customConstants && typeof customConstants === 'object') {
                serviceContainer.register('customPromptConstants', customConstants);
                console.log('[Initializer] customPromptConstants registered to service container');
            } else {
                console.warn('[Initializer::Marker] getTwitterCustomPromptConstants did not return a valid object. Cannot register customPromptConstants.');
                // Optional: register empty object or default value to prevent consumer errors
                // serviceContainer.register('customPromptConstants', {}, { singleton: true });
            }
        } else {
            console.error('[Initializer::Marker] FATAL: getTwitterCustomPromptConstants function not found. Cannot register customPromptConstants.');
            throw new Error('getTwitterCustomPromptConstants function not found. This is required for custom prompt functionality.');
        }

        // No longer register DataExtractionManager and UICoordinator here to avoid dependency order issues

        // EnhancedDataExtractor already registered above

    } catch (error) {
         console.error('[Initializer::Marker] Error during createMarker:', error); // Keep error
         throw error; // Re-throw critical errors to stop initialization
    }
}

// Moved DOM Event Handling Logic
function findTweetElement(element) {
    // Dependency check
    if (!serviceContainer) {
        console.error('[Initializer::DOM] ServiceContainer not available for SELECTORS.');
        return null;
    }
    const currentSelectors = serviceContainer.get('SELECTORS');
    if (!currentSelectors || !currentSelectors.TWEET) {
        console.error('[Initializer::DOM] SELECTORS.TWEET constant not available from ServiceContainer.');
        return null;
    }
    return element.closest(currentSelectors.TWEET);
}

// Core Initialization Function (Moved from content.js)
// Helper function to initialize new component infrastructure
function initializeComponentInfrastructure() {
    try {
        // 1. Initialize ErrorHandler
        if (typeof ErrorHandler !== 'undefined') {
            ErrorHandler.initialize();
        } else {
            console.warn('[Initializer] ErrorHandler not available');
        }
        
        // 2. Initialize ComponentContext
        if (typeof initializeComponentContext !== 'undefined' && serviceContainer) {
            const context = initializeComponentContext(serviceContainer);
            return context;
        } else {
            console.warn('[Initializer] ComponentContext not available');
            return null;
        }
        
    } catch (error) {
        console.error('[Initializer] Component infrastructure initialization failed:', error);
        throw error;
    }
}

// Helper function to create MarkerComponent after ComponentContext is available
function createMarkerComponent(componentContext) {
    try {
        if (!componentContext) {
            throw new Error('ComponentContext is required for MarkerComponent creation');
        }
        
        console.log('[Initializer] Creating MarkerComponent with ComponentContext...');
        
        markerComponent = componentFactory.createComponent('marker', {
            cache: true,
            id: 'main-marker', 
            context: componentContext
        });
        
        if (!markerComponent || !markerComponent.element) {
            throw new Error('Failed to create MarkerComponent or its element');
        }
        
        // Register the instance with ServiceContainer
        serviceContainer.register('mainMarkerComponent', markerComponent);
        console.log('[Initializer] mainMarkerComponent registered with ServiceContainer');
        
        // Add Marker Element to DOM
        document.body.appendChild(markerComponent.element);
        // MarkerComponent element added to DOM
        
    } catch (error) {
        console.error('[Initializer] Error creating MarkerComponent:', error);
        throw error;
    }
}

// Helper function to validate MarkerComponent after creation
function validateMarkerComponent() {
    if (!markerComponent || !markerComponent.element) {
        throw new Error('MarkerComponent creation failed - component or element missing');
    }
}

// Helper function to create GlobalModal after ComponentContext is available
function createGlobalModal(componentContext) {
    try {
        if (!componentContext) {
            throw new Error('ComponentContext is required for ModalComponent creation');
        }
        
        // Creating ModalComponent
        
        const globalModalInstance = componentFactory.createComponent('modal', {
            context: componentContext
        });
        
        if (!globalModalInstance || !globalModalInstance.element) {
            throw new Error('Failed to create ModalComponent or its element');
        }
        
        // Initialize the component
        globalModalInstance.initialize();
        
        // Register the instance with ServiceContainer
        serviceContainer.register('globalModalInstance', globalModalInstance);
        // Global modal instance registered
        
        // Add Modal Element to DOM
        document.body.appendChild(globalModalInstance.element);
        // ModalComponent element added to DOM
        
    } catch (error) {
        console.error('[Initializer] Error creating ModalComponent:', error);
        throw error;
    }
}

// Helper function to create UserRoleSelector service
function createUserRoleSelector(componentContext) {
    try {
        if (!componentContext) {
            throw new Error('ComponentContext is required for UserRoleSelector creation');
        }
        
        // Creating UserRoleSelector service
        
        const userRoleSelectorInstance = new UserRoleSelector(componentContext);
        userRoleSelectorInstance.initialize();
        
        // Register the service instance with ServiceContainer
        serviceContainer.register('userRoleSelector', userRoleSelectorInstance);
        // UserRoleSelector service registered
        
        // Global exposure for backward compatibility (important!)
        window.UserRoleSelector = UserRoleSelector;
        // UserRoleSelector exposed globally
        
    } catch (error) {
        console.error('[Initializer] Error creating UserRoleSelector service:', error);
        throw error;
    }
}

// Helper function to validate GlobalModal after creation
function validateGlobalModal() {
    const globalModalInstance = serviceContainer.get('globalModalInstance');
    if (!globalModalInstance || !globalModalInstance.element) {
        throw new Error('ModalComponent creation failed - globalModalInstance or element missing');
    }
}

function initializeComponents() {
    try {
        
        if (typeof DataExtractionManager === 'function') {
            const dataExtractionFactory = function(componentContext, selectors) {
                return new DataExtractionManager({
                    context: componentContext,
                    selectors: selectors,
                    debounceDelay: 150
                });
            };
            serviceContainer.register('dataExtractionManager', dataExtractionFactory, {
                dependencies: ['componentContext', 'SELECTORS']
            });
        } else {
            throw new Error('DataExtractionManager class not found');
        }

        if (typeof UICoordinator === 'function') {
            const uiCoordinatorFactory = function(componentContext) {
                return new UICoordinator({
                    context: componentContext,
                    markerComponent: serviceContainer.get('mainMarkerComponent'),
                    globalModal: serviceContainer.get('globalModalInstance')
                });
            };
            serviceContainer.register('uiCoordinator', uiCoordinatorFactory, {
                dependencies: ['componentContext']
            });
        } else {
            throw new Error('UICoordinator class not found');
        }
        
        
    } catch (error) {
        console.error('[Initializer] Component registration failed:', error);
        throw error;
    }
}

async function initializeSystem(componentContext) {
    try {
        
        if (!componentContext || !serviceContainer) {
            throw new Error('ComponentContext and ServiceContainer required for system');
        }
        
        const dataExtractionInstance = await serviceContainer.initialize('dataExtractionManager');
        
        const uiCoordinatorInstance = await serviceContainer.initialize('uiCoordinator');
        
        dataExtractionInstance.enable();
        
        
        // Store instances for potential future use
        if (!window.v2System) {
            window.v2System = {};
        }
        window.v2System.dataExtractionManager = dataExtractionInstance;
        window.v2System.uiCoordinator = uiCoordinatorInstance;
        
        return {
            dataExtractionManager: dataExtractionInstance,
            uiCoordinator: uiCoordinatorInstance
        };
        
    } catch (error) {
        console.error('[Initializer] System initialization failed:', error);
        throw error; // Don't mask errors, let it fail directly
    }
}

// Main initialization function - now much cleaner and focused
async function initializeApplication() {
    try {
        // 1. Wait for page load
        await waitForPageLoad();
        
        // 2. Create core services
        createMarker();
        validateCoreServices();
        validateRequiredServices();
        
        // 3. Initialize styles
        await initializeStyles();
        
        // 4. Setup API configuration (needed by AIService)
        setupApiConfigManager();
        
        // 5. Setup state management services
        await setupStateManager();
        setupMessageHandler();
        
        // 6. Initialize data services (requires apiConfigManager)
        await initializeDataServices();
        
        // 7. Initialize component infrastructure (after all services are ready)
        const componentContext = initializeComponentInfrastructure();
        
        if (componentContext && serviceContainer) {
            serviceContainer.register('componentContext', componentContext);
        }
        
        // 7.1. Initialize UserRoleSelector service early (before any component calls)
        createUserRoleSelector(componentContext);
        
        initializeComponents();
        
        // 7.2. Create MarkerComponent with ComponentContext
        createMarkerComponent(componentContext);
        validateMarkerComponent();
        
        createGlobalModal(componentContext);
        validateGlobalModal();
        
        await initializeSystem(componentContext);
        
        // 9. Return success with new infrastructure
        const result = createSuccessResult();
        result.componentContext = componentContext;
        return result;
        
    } catch (error) {
        // Use ErrorHandler if available
        if (typeof ErrorHandler !== 'undefined') {
            ErrorHandler.handleComponentError({ 
                constructor: { name: 'Initializer' },
                id: 'app-initializer',
                getState: () => ({})
            }, error, 'initialization');
        }
        
        console.error('%c[Initializer::App] CRITICAL ERROR during application initialization:%c', 'color: red; font-weight: bold;', 'color: inherit;', error);
        return createErrorResult(error);
    }
}

// Expose the main initialization function globally (if needed by content.js)
window.initializeApplication = initializeApplication; // This line IS KEPT for now

