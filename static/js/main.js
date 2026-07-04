// App state
let allNotes = [];
let selectedNotes = new Map(); // id -> note object
let currentCategory = 'all';
let searchQuery = '';

// DOM Elements
const releaseFeed = document.getElementById('release-feed');
const btnRefresh = document.getElementById('btn-refresh');
const spinnerIcon = document.getElementById('spinner-icon');
const lastUpdatedTime = document.getElementById('last-updated-time');
const searchInput = document.getElementById('search-input');
const filterContainer = document.getElementById('filter-container');
const floatingBar = document.getElementById('floating-bar');
const selectedCountVal = document.getElementById('selected-count-val');
const btnClearSelection = document.getElementById('btn-clear-selection');
const btnTweetSelected = document.getElementById('btn-tweet-selected');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh button
    btnRefresh.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Search input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().stripOrEmpty();
        renderNotes();
    });

    // Category filters
    filterContainer.addEventListener('click', (e) => {
        const filterChip = e.target.closest('.filter-chip');
        if (!filterChip) return;

        // Toggle active class
        document.querySelectorAll('.filter-chip').forEach(chip => chip.classList.remove('active'));
        filterChip.classList.add('active');

        currentCategory = filterChip.dataset.category;
        renderNotes();
    });

    // Clear Selection
    btnClearSelection.addEventListener('click', () => {
        selectedNotes.clear();
        updateFloatingBar();
        renderNotes();
    });

    // Tweet Selected
    btnTweetSelected.addEventListener('click', () => {
        if (selectedNotes.size === 0) return;
        
        let tweetText = '';
        if (selectedNotes.size === 1) {
            // Single update tweet
            const note = Array.from(selectedNotes.values())[0];
            tweetText = note.tweet_text;
        } else {
            // Multiple updates tweet compiler
            const selectedList = Array.from(selectedNotes.values());
            const header = `BigQuery Updates Alert 🚀\n`;
            let body = '';
            
            selectedList.forEach(note => {
                const line = `• [${note.category}] ${note.text_content}\n`;
                if ((header + body + line + '\n#BigQuery #GCP').length < 240) {
                    body += line;
                }
            });
            
            if (!body) {
                // If even the first one doesn't fit, truncate the first one
                const note = selectedList[0];
                body = `• [${note.category}] ${note.text_content.substring(0, 100)}...\n`;
            }
            
            tweetText = `${header}${body}\n#BigQuery #GCP`;
        }
        
        openTweetIntent(tweetText);
    });
}

// Utility to clean strings
String.prototype.stripOrEmpty = function() {
    return this.trim();
};

// Fetch release notes from backend API
async function fetchReleaseNotes(forceRefresh = false) {
    showLoading();
    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`API error: ${response.statusText}`);
        }
        
        const data = await response.json();
        allNotes = data.notes;
        lastUpdatedTime.textContent = `Last updated: ${data.last_fetched}`;
        
        // Clean up invalid selections (if any item was removed or changed)
        const currentIds = new Set(allNotes.map(n => n.id));
        for (let id of selectedNotes.keys()) {
            if (!currentIds.has(id)) {
                selectedNotes.delete(id);
            }
        }
        
        updateFloatingBar();
        renderNotes();
    } catch (error) {
        console.error('Error fetching release notes:', error);
        releaseFeed.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-triangle-exclamation empty-icon" style="color: var(--color-deprecation)"></i>
                <h3>Failed to load release notes</h3>
                <p>${error.message || 'Please check if the Flask server is running correctly.'}</p>
                <button class="btn btn-secondary btn-sm" style="margin-top: 1rem" onclick="fetchReleaseNotes(true)">Try Again</button>
            </div>
        `;
    } finally {
        hideLoading();
    }
}

// Show loading state
function showLoading() {
    btnRefresh.disabled = true;
    spinnerIcon.classList.add('spinning');
    
    // Render loading skeletons
    releaseFeed.innerHTML = `
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
    `;
}

// Hide loading state
function hideLoading() {
    btnRefresh.disabled = false;
    spinnerIcon.classList.remove('spinning');
}

// Render filtered and searched notes to the screen
function renderNotes() {
    const filtered = allNotes.filter(note => {
        // Filter by category
        const matchesCategory = currentCategory === 'all' || 
            note.category.toLowerCase() === currentCategory;
            
        // Filter by search query
        const searchTarget = `${note.date} ${note.category} ${note.text_content}`.toLowerCase();
        const matchesSearch = !searchQuery || searchTarget.includes(searchQuery);
        
        return matchesCategory && matchesSearch;
    });

    if (filtered.length === 0) {
        releaseFeed.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-folder-open empty-icon"></i>
                <h3>No updates found</h3>
                <p>Try searching for a different keyword or category.</p>
            </div>
        `;
        return;
    }

    releaseFeed.innerHTML = '';
    
    filtered.forEach(note => {
        const isSelected = selectedNotes.has(note.id);
        const card = document.createElement('div');
        card.className = `release-card ${isSelected ? 'selected' : ''}`;
        card.dataset.id = note.id;
        
        // Category styling tags
        let tagClass = 'tag-general';
        const catLower = note.category.toLowerCase();
        if (catLower.includes('feature')) tagClass = 'tag-feature';
        else if (catLower.includes('change')) tagClass = 'tag-change';
        else if (catLower.includes('deprecation') || catLower.includes('deprecated')) tagClass = 'tag-deprecation';
        
        card.innerHTML = `
            <div class="card-select-area">
                <div class="custom-checkbox">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>
            <div class="card-main">
                <div class="card-header">
                    <div class="card-header-left">
                        <span class="release-date">${note.date}</span>
                        <span class="tag-label ${tagClass}">${note.category}</span>
                    </div>
                    <div class="card-header-actions">
                        <button class="btn-card-tweet" data-tweet-btn>
                            <i class="fa-brands fa-x-twitter"></i> Tweet
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    ${note.html_content}
                </div>
            </div>
        `;
        
        // Add card selection toggle handler
        card.addEventListener('click', (e) => {
            // If the user clicked a link, the tweet button, or text selection within card, don't toggle card selection
            if (e.target.closest('a') || e.target.closest('[data-tweet-btn]') || window.getSelection().toString()) {
                return;
            }
            toggleSelection(note);
        });
        
        // Setup direct tweet button handler
        const tweetBtn = card.querySelector('[data-tweet-btn]');
        tweetBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openTweetIntent(note.tweet_text);
        });
        
        releaseFeed.appendChild(card);
    });
}

// Toggle selection state for an update card
function toggleSelection(note) {
    const card = document.querySelector(`.release-card[data-id="${note.id}"]`);
    
    if (selectedNotes.has(note.id)) {
        selectedNotes.delete(note.id);
        if (card) card.classList.remove('selected');
    } else {
        selectedNotes.set(note.id, note);
        if (card) card.classList.add('selected');
    }
    
    updateFloatingBar();
}

// Update floating bar stats and visibility
function updateFloatingBar() {
    const count = selectedNotes.size;
    selectedCountVal.textContent = count;
    
    if (count > 0) {
        floatingBar.classList.add('visible');
    } else {
        floatingBar.classList.remove('visible');
    }
}

// Helper to open Twitter / X intent URL
function openTweetIntent(text) {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'width=550,height=420,toolbar=no,menubar=no,scrollbars=yes');
}
