/**
 * CryptoGlance — Onboarding Script
 * Handles step navigation and the "Open CryptoGlance" finish action.
 */

document.addEventListener('DOMContentLoaded', () => {
  const steps = document.querySelectorAll('.onboarding-step');
  const dots = document.querySelectorAll('.dot');
  let currentStep = 1;

  function showStep(n) {
    currentStep = n;
    steps.forEach(s => s.classList.toggle('active', parseInt(s.dataset.step) === n));
    dots.forEach(d => d.classList.toggle('active', parseInt(d.dataset.step) === n));
  }

  // Next buttons
  document.querySelectorAll('.btn-next[data-next]').forEach(btn => {
    btn.addEventListener('click', () => {
      showStep(parseInt(btn.dataset.next));
    });
  });

  // Dots navigation
  dots.forEach(dot => {
    dot.addEventListener('click', () => {
      showStep(parseInt(dot.dataset.step));
    });
  });

  // Finish button — open side panel
  const finishBtn = document.getElementById('btn-finish');
  if (finishBtn) {
    finishBtn.addEventListener('click', async () => {
      // Set engagement install date
      try {
        const data = await chrome.storage.local.get('cryptoglance_engagement');
        const engagement = data.cryptoglance_engagement || {};
        if (!engagement.installDate) {
          engagement.installDate = new Date().toISOString();
          await chrome.storage.local.set({ cryptoglance_engagement: engagement });
        }
      } catch (e) {
        console.warn('Could not set install date:', e);
      }

      // Try to open the side panel via message to background
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab) {
          await chrome.sidePanel.open({ windowId: tab.windowId });
        }
      } catch (e) {
        // Side panel may not be openable from onboarding page
        console.warn('Could not open side panel from onboarding:', e);
      }

      // Close onboarding tab
      window.close();
    });
  }

  // Keyboard navigation
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'Enter') {
      if (currentStep < steps.length) showStep(currentStep + 1);
    }
    if (e.key === 'ArrowLeft') {
      if (currentStep > 1) showStep(currentStep - 1);
    }
  });
});
