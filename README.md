# BigQuery Release Pulse

A premium web dashboard to fetch, view, filter, and share Google Cloud BigQuery release notes. Built using **Python Flask**, **plain HTML5**, **modern CSS3**, and **vanilla JavaScript**.

## Features

1. **Live XML Processing**: Fetches and parses the official BigQuery release notes feed from `https://docs.cloud.google.com/feeds/bigquery-release-notes.xml`.
2. **Dynamic Dashboard UI**: Clean timeline styled with a space-dark glassmorphic theme.
3. **Multi-level Feed Filtering**: Filter by release category (Features, Announcements, Changes, Deprecations, etc.) and search using real-time text matching.
4. **Social Tweet Composer**:
   - Select any update card and auto-generate a structured tweet draft.
   - Text selection highlight: Highlight any text on the page to spawn a floating tooltip to draft *only* the highlighted text.
   - Circular progress indicator showing character limit (max 280) with warnings as you approach limits.
   - Preset hashtags drawer to quickly format your posts.
5. **Caching Layer**: In-memory caching for faster subsequent loads, with a force-refresh trigger that spins on reload.

## Getting Started

### Prerequisites

- Python 3.x
- Flask (`pip install flask`)
- BeautifulSoup4 (`pip install beautifulsoup4`)

### Running the App

1. Navigate to the project directory:
   ```bash
   cd bigquery-release-notes-app
   ```

2. Run the Flask server:
   ```bash
   python3 app.py
   ```

3. Open your browser and navigate to:
   ```
   http://localhost:5000
   ```

## File Structure

- `app.py` - Flask server, XML parser, and API endpoint
- `templates/index.html` - Dashboard HTML layout
- `static/css/styles.css` - Custom styling (Glassmorphism, Dark Theme, Animations)
- `static/js/app.js` - Feed fetching, filtering, text selection, and Tweet composer logic
