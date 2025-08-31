document.addEventListener('DOMContentLoaded', () => {

 
  const settingsButton = document.getElementById('openSettings');
  if (settingsButton) {
    settingsButton.addEventListener('click', () => {
      try {
        chrome.runtime.openOptionsPage();
      } catch (error) {
        console.error('Failed to open options page:', error);
      }
    });
  } else {
    console.error('Could not find the settings button (id="openSettings") in popup.html');
  }

  const rolesButton = document.getElementById('openCustomRoles');
  if (rolesButton) {
    rolesButton.addEventListener('click', () => {
      try {
        const optionsUrl = chrome.runtime.getURL('options.html');
        chrome.tabs.query({ url: optionsUrl }, (tabs) => {
          if (tabs && tabs.length > 0) {
            chrome.tabs.update(tabs[0].id, { active: true, url: optionsUrl + '#roles' });
          } else {
            chrome.tabs.create({ url: optionsUrl + '#roles' });
          }
        });
      } catch (error) {
        console.error('Failed to open options page with #roles hash:', error);
      }
    });
  } else {
    console.error('Could not find the custom roles button (id="openCustomRoles") in popup.html');
  }

  const toggleSwitch = document.getElementById('extractorToggle');
  if (toggleSwitch) {
    chrome.storage.sync.get(['commentExtractorEnabled'], (result) => {
      toggleSwitch.checked = result.commentExtractorEnabled === undefined ? true : result.commentExtractorEnabled;
    });
    toggleSwitch.addEventListener('change', (event) => {
      const isEnabled = event.target.checked;
      chrome.storage.sync.set({ commentExtractorEnabled: isEnabled });
      chrome.tabs.query({ active: true, url: ['*://*.twitter.com/*', '*://*.x.com/*'] }, (tabs) => {
        if (tabs && tabs.length > 0 && tabs[0].id) {
          chrome.tabs.sendMessage(tabs[0].id, { type: 'TOGGLE_EXTRACTOR', enabled: isEnabled }, (response) => {
            if (chrome.runtime.lastError) {
            } else {
            }
          });
        }
      });
    });
  } else {
    console.error('Could not find the toggle switch (id="extractorToggle") in popup.html');
  }

}); 


chrome.storage.onChanged.addListener((changes, namespace) => {

  // Keep listener structure for potential future use with other storage keys
  // Storage changes monitored for potential future use
});
