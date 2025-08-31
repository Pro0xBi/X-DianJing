async function main() {
    // --- Existing initialization logic --- 
    if (window.initializeApplication) {
        
        const initResult = await window.initializeApplication();

        if (initResult && initResult.success) {

            // Destructure necessary instances from initResult
            const {
                markerComponent,
                eventManager: localEventManager, // Renamed to avoid conflict if any global eventManager exists
                enhancedDataExtractor: localEnhancedDataExtractor,
                componentFactory: localComponentFactory,
                aiService: localAiService,
                serviceContainer: localServiceContainer // Added serviceContainer as well
            } = initResult;

            // Check if necessary components/services are available from initResult
            if (!markerComponent || !localEventManager || !localEnhancedDataExtractor || !localComponentFactory || !localAiService || !localServiceContainer) {
                console.error('[ContentScript] Some components are missing, initialization failed');
                return;
            }
             

            // 1. Initialize State Manager (loads initial state from storage)
            // MODIFIED: Get stateManager from ServiceContainer
            const stateManagerInstance = localServiceContainer.get('stateManager');

            if (stateManagerInstance && typeof stateManagerInstance.initialize === 'function') {
                await stateManagerInstance.initialize(); 
            } else {
                if (!stateManagerInstance) {
                    console.error('[ContentScript] Failed to get stateManager instance from ServiceContainer! Cannot initialize state.');
                } else {
                    console.error('[ContentScript] stateManager.initialize not found on instance from ServiceContainer! Cannot initialize state.');
                }
                return; // Critical failure if state manager can't init
            }

            

            window.serviceContainer = localServiceContainer;
            
            // System initialized successfully

            

        } else {
             console.error('[ContentScript] initializeApplication failed:', initResult?.error);
        }
    } else {
      console.error("[ContentScript] CRITICAL: window.initializeApplication function not found. Check script loading order in manifest.json.");
    }
}

main().catch(error => {
    console.error('[ContentScript] Uncaught error during main execution:', error);
}); // Execute the main logic and catch potential top-level errors

// Keep existing storage listener if it handles other things
chrome.storage.onChanged.addListener((changes, namespace) => {
    // Keep other storage change handling logic
    if (namespace === 'sync') {
      
        // Add logic here if content script needs to react to other storage changes
    }
});