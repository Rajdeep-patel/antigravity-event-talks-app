import urllib.request
import xml.etree.ElementTree as ET
import re
from datetime import datetime
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

# Constants
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_TIMEOUT = 300  # Cache for 5 minutes

# In-memory cache
_cache = {
    "data": None,
    "last_fetched": None
}

def clean_html_for_tweet(html_content):
    """Converts HTML content to clean plain text suitable for a Tweet."""
    if not html_content:
        return ""
    soup = BeautifulSoup(html_content, "html.parser")
    
    # Replace links with text + href if short, or just text
    for a in soup.find_all("a"):
        href = a.get("href")
        text = a.get_text()
        if href and not href.startswith("#"):
            a.replace_with(f"{text} ({href})")
        else:
            a.replace_with(text)
            
    # Replace code blocks/inline code with backticks
    for code in soup.find_all("code"):
        code.replace_with(f"`{code.get_text()}`")
        
    text = soup.get_text()
    # Normalize whitespace
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_release_notes():
    """Fetches and parses the BigQuery release notes XML feed."""
    req = urllib.request.Request(
        FEED_URL, 
        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"}
    )
    
    with urllib.request.urlopen(req) as response:
        xml_data = response.read()
        
    root = ET.fromstring(xml_data)
    ns = "{http://www.w3.org/2005/Atom}"
    
    parsed_entries = []
    all_categories = set(["Feature", "Announcement", "Changed", "Deprecated", "Fix"])
    
    for entry in root.findall(f"{ns}entry"):
        title_el = entry.find(f"{ns}title")
        updated_el = entry.find(f"{ns}updated")
        link_el = entry.find(f"{ns}link")
        content_el = entry.find(f"{ns}content")
        
        title = title_el.text if title_el is not None else "Unknown Date"
        updated = updated_el.text if updated_el is not None else ""
        link_href = link_el.attrib.get("href") if link_el is not None else ""
        content_html = content_el.text if content_el is not None else ""
        
        # Split content into distinct updates using BeautifulSoup
        soup = BeautifulSoup(content_html, "html.parser")
        
        updates = []
        current_category = "Feature"  # default fallback
        current_elements = []
        
        # Helper to push a parsed update segment
        def push_update(cat, elements):
            if not elements:
                return
            html_str = "".join(str(x) for x in elements).strip()
            # Clean up trailing/leading whitespace and empty tags
            if not html_str:
                return
            clean_text = clean_html_for_tweet(html_str)
            
            # Generate a unique update ID
            update_id = f"up-{datetime.now().strftime('%Y%m%d%H%M%S')}-{hash(html_str) & 0xffffffff}"
            
            updates.append({
                "id": update_id,
                "category": cat,
                "html": html_str,
                "text": clean_text
            })
            all_categories.add(cat)
            
        for child in soup.contents:
            if child.name in ["h3", "h4", "h2"]:
                # Save previous update before starting new section
                push_update(current_category, current_elements)
                current_elements = []
                current_category = child.get_text().strip()
                # Normalize common category names
                if "feature" in current_category.lower():
                    current_category = "Feature"
                elif "announcement" in current_category.lower():
                    current_category = "Announcement"
                elif "changed" in current_category.lower() or "change" in current_category.lower():
                    current_category = "Changed"
                elif "deprecated" in current_category.lower():
                    current_category = "Deprecated"
                elif "fix" in current_category.lower():
                    current_category = "Fix"
            elif child.name is not None or (isinstance(child, str) and child.strip()):
                current_elements.append(child)
                
        # Push the final update section
        push_update(current_category, current_elements)
        
        parsed_entries.append({
            "id": entry.find(f"{ns}id").text if entry.find(f"{ns}id") is not None else title.replace(" ", "_"),
            "date": title,
            "updated": updated,
            "link": link_href,
            "updates": updates
        })
        
    return {
        "entries": parsed_entries,
        "categories": sorted(list(all_categories))
    }

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/notes")
def get_notes():
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    
    now = datetime.now()
    if (
        force_refresh or 
        _cache["data"] is None or 
        _cache["last_fetched"] is None or 
        (now - _cache["last_fetched"]).total_seconds() > CACHE_TIMEOUT
    ):
        try:
            parsed_data = parse_release_notes()
            _cache["data"] = parsed_data
            _cache["last_fetched"] = now
            return jsonify({
                "status": "success",
                "source": "live",
                "fetched_at": now.isoformat(),
                "data": parsed_data
            })
        except Exception as e:
            # If live fetch fails but cache exists, return cache as fallback
            if _cache["data"] is not None:
                return jsonify({
                    "status": "warning",
                    "message": f"Failed to fetch live feed ({str(e)}). Returning cached data.",
                    "source": "cache",
                    "fetched_at": _cache["last_fetched"].isoformat(),
                    "data": _cache["data"]
                })
            return jsonify({
                "status": "error",
                "message": f"Failed to fetch and parse feed: {str(e)}"
            }), 500
            
    return jsonify({
        "status": "success",
        "source": "cache",
        "fetched_at": _cache["last_fetched"].isoformat(),
        "data": _cache["data"]
    })

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
