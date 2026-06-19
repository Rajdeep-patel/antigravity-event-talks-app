/* ----------------------------------------------------
   BigQuery Release Pulse - Client Logic
   ---------------------------------------------------- */

document.addEventListener('DOMContentLoaded', () => {
    // App State
    let releaseData = [];
    let categoriesList = [];
    let activeCategory = 'all';
    let searchQuery = '';
    
    // Tweet Composer State
    let selectedUpdate = null;
    let selectedText = ''; // For text highlight drafts
    const activeHashtags = new Set(['#BigQuery']); // Default tag active

    // DOM Elements - Fetch/States
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const lastUpdatedText = document.getElementById('last-updated');
    const resultsCountBadge = document.getElementById('results-count');
    const loadingState = document.getElementById('loading-state');
    const emptyState = document.getElementById('empty-state');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const retryBtn = document.getElementById('retry-btn');
    const releaseNotesContainer = document.getElementById('release-notes-container');

    // DOM Elements - Toolbar
    const searchInput = document.getElementById('search-input');
    const categoryFilters = document.getElementById('category-filters');

    // DOM Elements - Social Composer
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const charProgress = document.getElementById('char-progress');
    const tweetBtn = document.getElementById('tweet-btn');
    const clearComposerBtn = document.getElementById('clear-composer');
    const composerSourceInfo = document.getElementById('composer-source-info');
    const hashtagButtons = document.querySelectorAll('.tag-helper-btn');

    // DOM Elements - Selection Popover
    const selectionPopover = document.getElementById('selection-popover');
    const popoverTweetBtn = document.getElementById('popover-tweet-btn');

    // Circular Progress Ring Configuration
    const ringRadius = 14;
    const ringCircumference = 2 * Math.PI * ringRadius; // ~87.96
    charProgress.style.strokeDasharray = `${ringCircumference} ${ringCircumference}`;
    charProgress.style.strokeDashoffset = ringCircumference;

    /* ----------------------------------------------------
       Initialization
       ---------------------------------------------------- */
    fetchNotes(false);
    setupEventListeners();
    updateComposerUI();

    /* ----------------------------------------------------
       Event Listeners Setup
       ---------------------------------------------------- */
    function setupEventListeners() {
        // Refresh triggers
        refreshBtn.addEventListener('click', () => fetchNotes(true));
        retryBtn.addEventListener('click', () => fetchNotes(true));

        // Filters and Search
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.toLowerCase().trim();
            renderTimeline();
        });

        // Hashtag selectors
        hashtagButtons.forEach(btn => {
            const tag = btn.dataset.tag;
            // Highlight default active tags
            if (activeHashtags.has(tag)) {
                btn.classList.add('active');
            }
            
            btn.addEventListener('click', () => {
                if (activeHashtags.has(tag)) {
                    activeHashtags.delete(tag);
                    btn.classList.remove('active');
                } else {
                    activeHashtags.add(tag);
                    btn.classList.add('active');
                }
                regenerateTweetDraft();
            });
        });

        // Composer Textarea input
        tweetTextarea.addEventListener('input', () => {
            updateCharacterProgress();
            // Enable/disable tweet button based on contents and length
            validateComposer();
        });

        // Tweet action
        tweetBtn.addEventListener('click', shareOnTwitter);
        
        // Clear Composer
        clearComposerBtn.addEventListener('click', () => {
            selectedUpdate = null;
            selectedText = '';
            tweetTextarea.value = '';
            
            // Remove active state from selected buttons in timeline
            document.querySelectorAll('.select-btn.selected').forEach(btn => {
                btn.classList.remove('selected');
                btn.querySelector('span').textContent = 'Select to Tweet';
            });
            
            updateComposerUI();
            showToast('Composer cleared', 'info');
        });

        // Text Selection event listener (for highlight to tweet feature)
        document.addEventListener('mouseup', handleTextSelection);
        document.addEventListener('selectionchange', handleTextSelection);

        // Popover Action
        popoverTweetBtn.addEventListener('mousedown', (e) => {
            // Use mousedown instead of click to fire before selection clears
            e.preventDefault();
            draftFromSelection();
        });
    }

    /* ----------------------------------------------------
       API Fetching
       ---------------------------------------------------- */
    async function fetchNotes(forceRefresh = false) {
        // Update loading UI states
        refreshBtn.classList.add('loading');
        loadingState.classList.remove('hidden');
        releaseNotesContainer.classList.add('hidden');
        emptyState.classList.add('hidden');
        errorState.classList.add('hidden');
        
        try {
            const response = await fetch(`/api/notes${forceRefresh ? '?refresh=true' : ''}`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const payload = await response.json();
            
            if (payload.status === 'error') {
                throw new Error(payload.message || 'API error occurred');
            }
            
            releaseData = payload.data.entries || [];
            categoriesList = payload.data.categories || [];
            
            // Format Last Updated Text
            const fetchDate = new Date(payload.fetched_at);
            lastUpdatedText.textContent = `Updated: ${fetchDate.toLocaleTimeString()}`;
            
            // Show alert for live vs cached content
            if (forceRefresh) {
                if (payload.source === 'live') {
                    showToast('Successfully fetched latest release notes from Google Cloud!', 'success');
                } else if (payload.status === 'warning') {
                    showToast(payload.message, 'warning');
                }
            }
            
            // Render UI
            renderCategoryChips();
            renderTimeline();
            
            loadingState.classList.add('hidden');
            releaseNotesContainer.classList.remove('hidden');
        } catch (error) {
            console.error('Fetch error:', error);
            errorMessage.textContent = error.message || 'Failed to connect to the feed service.';
            
            loadingState.classList.add('hidden');
            errorState.classList.remove('hidden');
            showToast('Failed to sync release notes.', 'error');
        } finally {
            refreshBtn.classList.remove('loading');
        }
    }

    /* ----------------------------------------------------
       Rendering Components
       ---------------------------------------------------- */
    function renderCategoryChips() {
        // Keep "All" chip, clear rest
        const allBtn = categoryFilters.querySelector('[data-category="all"]');
        categoryFilters.innerHTML = '';
        categoryFilters.appendChild(allBtn);
        
        categoriesList.forEach(category => {
            const btn = document.createElement('button');
            btn.className = `filter-chip`;
            btn.dataset.category = category;
            btn.textContent = category;
            
            if (activeCategory === category) {
                btn.classList.add('active');
            }
            
            btn.addEventListener('click', () => {
                categoryFilters.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
                btn.classList.add('active');
                activeCategory = category;
                renderTimeline();
            });
            
            categoryFilters.appendChild(btn);
        });
        
        // Reset "All" click listener
        allBtn.addEventListener('click', () => {
            categoryFilters.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
            allBtn.classList.add('active');
            activeCategory = 'all';
            renderTimeline();
        });
    }

    function renderTimeline() {
        releaseNotesContainer.innerHTML = '';
        let totalMatches = 0;
        
        releaseData.forEach(entry => {
            // Filter updates within entry
            const filteredUpdates = entry.updates.filter(update => {
                const matchesCategory = (activeCategory === 'all' || update.category.toLowerCase() === activeCategory.toLowerCase());
                const matchesSearch = (!searchQuery || 
                    update.text.toLowerCase().includes(searchQuery) || 
                    update.category.toLowerCase().includes(searchQuery) ||
                    entry.date.toLowerCase().includes(searchQuery)
                );
                return matchesCategory && matchesSearch;
            });
            
            if (filteredUpdates.length === 0) return;
            
            totalMatches += filteredUpdates.length;

            // Create entry card
            const card = document.createElement('article');
            card.className = 'date-card';
            
            const cardHeader = document.createElement('div');
            cardHeader.className = 'date-card-header';
            
            const dateTitle = document.createElement('h3');
            dateTitle.className = 'date-title';
            dateTitle.textContent = entry.date;
            
            const actionsDiv = document.createElement('div');
            actionsDiv.className = 'date-card-actions';
            
            // Link icon to copy direct link to release page
            const copyLinkBtn = document.createElement('button');
            copyLinkBtn.className = 'link-btn';
            copyLinkBtn.title = 'Copy reference URL';
            copyLinkBtn.innerHTML = `
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke-linecap="round"/>
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke-linecap="round"/>
                </svg>
            `;
            copyLinkBtn.addEventListener('click', () => {
                copyToClipboard(entry.link);
                showToast('Link copied to clipboard!', 'success');
            });
            
            actionsDiv.appendChild(copyLinkBtn);
            cardHeader.appendChild(dateTitle);
            cardHeader.appendChild(actionsDiv);
            card.appendChild(cardHeader);
            
            const updatesList = document.createElement('div');
            updatesList.className = 'updates-list';
            
            filteredUpdates.forEach(update => {
                const updateItem = document.createElement('div');
                updateItem.className = 'update-item';
                
                const itemHeader = document.createElement('div');
                itemHeader.className = 'update-item-header';
                
                const categoryTag = document.createElement('span');
                const catClass = update.category.toLowerCase();
                categoryTag.className = `category-tag ${catClass}`;
                categoryTag.textContent = update.category;
                
                const itemActions = document.createElement('div');
                itemActions.className = 'item-actions';
                
                const selectBtn = document.createElement('button');
                const isSelected = selectedUpdate && selectedUpdate.id === update.id && !selectedText;
                selectBtn.className = `select-btn ${isSelected ? 'selected' : ''}`;
                selectBtn.innerHTML = `
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                    </svg>
                    <span>${isSelected ? 'Selected' : 'Select to Tweet'}</span>
                `;
                
                selectBtn.addEventListener('click', () => {
                    toggleSelectUpdate(update, entry, selectBtn);
                });
                
                itemActions.appendChild(selectBtn);
                itemHeader.appendChild(categoryTag);
                itemHeader.appendChild(itemActions);
                
                const updateBody = document.createElement('div');
                updateBody.className = 'update-body';
                updateBody.innerHTML = update.html;
                
                updateItem.appendChild(itemHeader);
                updateItem.appendChild(updateBody);
                updatesList.appendChild(updateItem);
            });
            
            card.appendChild(updatesList);
            releaseNotesContainer.appendChild(card);
        });
        
        // Show count
        resultsCountBadge.textContent = `${totalMatches} update${totalMatches === 1 ? '' : 's'} found`;
        
        // Handle empty timeline
        if (totalMatches === 0) {
            emptyState.classList.remove('hidden');
            releaseNotesContainer.classList.add('hidden');
        } else {
            emptyState.classList.add('hidden');
            releaseNotesContainer.classList.remove('hidden');
        }
    }

    /* ----------------------------------------------------
       Tweet Selection Mechanics
       ---------------------------------------------------- */
    function toggleSelectUpdate(update, entry, button) {
        selectedText = ''; // Clear selection text if checkbox clicked
        
        // If already selected, clear it
        if (selectedUpdate && selectedUpdate.id === update.id) {
            selectedUpdate = null;
            button.classList.remove('selected');
            button.querySelector('span').textContent = 'Select to Tweet';
            tweetTextarea.value = '';
        } else {
            // Remove previous selections visually
            document.querySelectorAll('.select-btn.selected').forEach(btn => {
                btn.classList.remove('selected');
                btn.querySelector('span').textContent = 'Select to Tweet';
            });
            
            selectedUpdate = {
                id: update.id,
                category: update.category,
                text: update.text,
                date: entry.date,
                link: entry.link
            };
            
            button.classList.add('selected');
            button.querySelector('span').textContent = 'Selected';
            regenerateTweetDraft();
            
            showToast('Drafted update in Composer!', 'info');
        }
        
        updateComposerUI();
    }

    function regenerateTweetDraft() {
        let text = '';
        
        if (selectedText) {
            // User manually highlighted text
            text = `"${selectedText.substring(0, 160)}${selectedText.length > 160 ? '...' : ''}"`;
            
            // Append link if available
            if (selectedUpdate && selectedUpdate.link) {
                text += `\n\nRef: ${selectedUpdate.link}`;
            } else if (releaseData.length > 0) {
                // Fallback to top release notes link
                text += `\n\nRef: ${releaseData[0].link}`;
            }
        } else if (selectedUpdate) {
            // User selected an entire update block
            const dateStr = selectedUpdate.date;
            const categoryStr = selectedUpdate.category;
            const bodyStr = selectedUpdate.text;
            
            // Format draft: "[BigQuery] Feature (June 17): Body text... URL"
            const header = `[BigQuery] ${categoryStr} (${dateStr}): `;
            const urlStr = `\n\nRef: ${selectedUpdate.link}`;
            
            // Max available space for body
            const maxBodyLength = 280 - header.length - urlStr.length - 20; // safe padding
            
            let slicedBody = bodyStr;
            if (bodyStr.length > maxBodyLength) {
                slicedBody = bodyStr.substring(0, maxBodyLength - 3) + '...';
            }
            
            text = `${header}${slicedBody}${urlStr}`;
        }
        
        // Append Hashtags that fit
        if (text) {
            const hashtagStr = ' ' + Array.from(activeHashtags).join(' ');
            // Only append hashtags if it fits under 280 limit
            if (text.length + hashtagStr.length <= 270) {
                text = text.replace(/(\n\nRef:.*)/, `$1${hashtagStr}`);
            }
        }
        
        tweetTextarea.value = text;
        updateCharacterProgress();
        validateComposer();
    }

    function updateComposerUI() {
        if (selectedText) {
            composerSourceInfo.innerHTML = `
                <span class="source-label" style="color: #a855f7;">Snippet Selection</span>
                <span class="source-date">Selected text from article</span>
            `;
            clearComposerBtn.classList.remove('hidden');
        } else if (selectedUpdate) {
            composerSourceInfo.innerHTML = `
                <span class="source-label" style="color: var(--color-primary);">${selectedUpdate.category}</span>
                <span class="source-date">${selectedUpdate.date}</span>
            `;
            clearComposerBtn.classList.remove('hidden');
        } else {
            composerSourceInfo.innerHTML = `
                <span class="source-label">No update selected</span>
                <span class="source-date">Select an update from the timeline to edit.</span>
            `;
            clearComposerBtn.classList.add('hidden');
            tweetTextarea.value = '';
            updateCharacterProgress();
            validateComposer();
        }
    }

    function updateCharacterProgress() {
        const length = tweetTextarea.value.length;
        const remaining = 280 - length;
        
        charCounter.textContent = remaining;
        
        // Update Counter Color Indicators
        charCounter.className = 'char-counter';
        if (remaining <= 30 && remaining > 0) {
            charCounter.classList.add('warning');
        } else if (remaining <= 0) {
            charCounter.classList.add('danger');
        }
        
        // Update Progress SVG Circle
        let percentage = Math.min(length / 280, 1);
        let offset = ringCircumference - (percentage * ringCircumference);
        charProgress.style.strokeDashoffset = offset;
        
        // Circular ring color states
        if (remaining <= 0) {
            charProgress.style.stroke = 'var(--color-error)';
        } else if (remaining <= 30) {
            charProgress.style.stroke = 'var(--color-warning)';
        } else {
            charProgress.style.stroke = 'var(--color-primary)';
        }
    }

    function validateComposer() {
        const text = tweetTextarea.value.trim();
        const isValid = text.length > 0 && text.length <= 280;
        tweetBtn.disabled = !isValid;
    }

    function shareOnTwitter() {
        const text = tweetTextarea.value.trim();
        if (!text) return;
        
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank', 'width=550,height=420');
        showToast('Opened Twitter sharing portal!', 'success');
    }

    /* ----------------------------------------------------
       Text Highlight Detection & Floating Button
       ---------------------------------------------------- */
    function handleTextSelection() {
        const selection = window.getSelection();
        const selectedString = selection.toString().trim();
        
        // If selection is empty, hide popover
        if (!selectedString) {
            selectionPopover.classList.add('hidden');
            selectionPopover.classList.remove('visible');
            return;
        }
        
        // Check if selection is within the timeline container
        let isInsideTimeline = false;
        let node = selection.anchorNode;
        while (node) {
            if (node.id === 'release-notes-container') {
                isInsideTimeline = true;
                break;
            }
            node = node.parentNode;
        }
        
        if (!isInsideTimeline) {
            selectionPopover.classList.add('hidden');
            selectionPopover.classList.remove('visible');
            return;
        }
        
        // Find anchor update element context
        let currentUpdateNode = selection.anchorNode;
        let updateId = null;
        let updateLink = '';
        while (currentUpdateNode && currentUpdateNode !== document.body) {
            if (currentUpdateNode.classList && currentUpdateNode.classList.contains('update-item')) {
                // Find update details
                const selectBtn = currentUpdateNode.querySelector('.select-btn');
                // Travel up to date card to find link
                let cardNode = currentUpdateNode.parentNode;
                while (cardNode && !cardNode.classList.contains('date-card')) {
                    cardNode = cardNode.parentNode;
                }
                if (cardNode) {
                    const linkBtn = cardNode.querySelector('.link-btn');
                    // Fetch title / date or link if stored
                }
                break;
            }
            currentUpdateNode = currentUpdateNode.parentNode;
        }
        
        // Position Popover
        try {
            const range = selection.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            
            // Position above selection center
            const popoverWidth = 130; // approx
            const popoverHeight = 36; // approx
            
            // Calculate absolute positions relative to viewport
            const left = rect.left + rect.width / 2 - popoverWidth / 2;
            const top = rect.top - popoverHeight - 8;
            
            selectionPopover.style.left = `${Math.max(10, Math.min(window.innerWidth - popoverWidth - 10, left))}px`;
            selectionPopover.style.top = `${Math.max(10, top)}px`;
            
            selectionPopover.classList.remove('hidden');
            // Allow layout repaint before setting opacity
            setTimeout(() => {
                selectionPopover.classList.add('visible');
            }, 10);
            
            selectedText = selectedString;
        } catch (e) {
            console.error('Error positioning selection popover:', e);
        }
    }

    function draftFromSelection() {
        if (!selectedText) return;
        
        // Reset full-update selections visually
        document.querySelectorAll('.select-btn.selected').forEach(btn => {
            btn.classList.remove('selected');
            btn.querySelector('span').textContent = 'Select to Tweet';
        });
        
        // Reset composer selected update context (we draft strictly from text now)
        selectedUpdate = null;
        
        // Attempt to find closest link to selected text block
        const selection = window.getSelection();
        let node = selection.anchorNode;
        while (node && node !== document.body) {
            if (node.classList && node.classList.contains('update-item')) {
                // Found update row, let's find the card's source url
                let card = node.parentNode;
                while (card && !card.classList.contains('date-card')) {
                    card = card.parentNode;
                }
                if (card) {
                    // Try to find if there is an entry link we can grab
                    const entryIdx = Array.from(releaseNotesContainer.children).indexOf(card);
                    if (entryIdx !== -1 && releaseData[entryIdx]) {
                        selectedUpdate = {
                            id: 'highlight',
                            category: 'Selected Highlight',
                            text: selectedText,
                            date: releaseData[entryIdx].date,
                            link: releaseData[entryIdx].link
                        };
                    }
                }
                break;
            }
            node = node.parentNode;
        }

        regenerateTweetDraft();
        updateComposerUI();
        
        // Hide Popover & Clear selection visually
        selectionPopover.classList.add('hidden');
        selectionPopover.classList.remove('visible');
        window.getSelection().removeAllRanges();
        
        // Smooth scroll to composer on small screens
        if (window.innerWidth <= 960) {
            document.querySelector('.social-aside').scrollIntoView({ behavior: 'smooth' });
        }
        
        showToast('Drafted snippet selection!', 'info');
    }

    /* ----------------------------------------------------
       Helper Functions
       ---------------------------------------------------- */
    function copyToClipboard(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text);
        } else {
            // Fallback for older browsers
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed'; // prevent scroll jumps
            document.body.appendChild(textarea);
            textarea.select();
            try {
                document.execCommand('copy');
            } catch (err) {
                console.error('Fallback clipboard copy failed:', err);
            }
            document.body.removeChild(textarea);
        }
    }

    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        const textSpan = document.createElement('span');
        textSpan.className = 'toast-content';
        textSpan.textContent = message;
        
        const closeBtn = document.createElement('button');
        closeBtn.className = 'toast-close';
        closeBtn.innerHTML = '&times;';
        closeBtn.addEventListener('click', () => {
            toast.remove();
        });
        
        toast.appendChild(textSpan);
        toast.appendChild(closeBtn);
        toastContainer.appendChild(toast);
        
        // Auto-remove after 4 seconds
        setTimeout(() => {
            toast.style.animation = 'fade-out 0.5s ease forwards';
            setTimeout(() => {
                toast.remove();
            }, 500);
        }, 4000);
    }
});
