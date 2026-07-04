import os
import time
from flask import Flask, render_template, jsonify, request
import feedparser
from bs4 import BeautifulSoup
import urllib.parse

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache for feed data
_cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION_SECS = 300  # 5 minutes cache

def parse_feed():
    feed = feedparser.parse(FEED_URL)
    items = []
    
    for entry in feed.entries:
        date_str = entry.get('title', 'Unknown Date')
        summary_html = entry.get('summary', '')
        entry_link = entry.get('link', 'https://cloud.google.com/bigquery/docs/release-notes')
        
        soup = BeautifulSoup(summary_html, 'html.parser')
        h3s = soup.find_all('h3')
        
        if not h3s:
            # Fallback if no <h3> headings found
            text = soup.get_text().strip()
            # Clean up double newlines
            text_cleaned = " ".join([t.strip() for t in text.split() if t.strip()])
            
            # Simple tweet compilation
            tweet_text = f"BigQuery Update ({date_str}): {text_cleaned}"
            if len(tweet_text) > 230:
                tweet_text = tweet_text[:227] + "..."
            tweet_text += f"\n\nSource: {entry_link}\n#BigQuery #GCP"
            
            items.append({
                'id': entry.get('id', f"{date_str}-general"),
                'date': date_str,
                'category': 'General',
                'html_content': summary_html,
                'text_content': text_cleaned,
                'tweet_text': tweet_text,
                'link': entry_link
            })
            continue
            
        for i, h3 in enumerate(h3s):
            category = h3.get_text().strip()
            
            # Group all sibling tags until the next h3
            sibling_htmls = []
            sibling_texts = []
            sibling = h3.next_sibling
            while sibling and sibling.name != 'h3':
                if sibling.name:
                    sibling_htmls.append(str(sibling))
                    sibling_texts.append(sibling.get_text().strip())
                sibling = sibling.next_sibling
                
            html_content = "".join(sibling_htmls)
            # Clean up white space and double line breaks in texts
            text_content = " ".join(" ".join(sibling_texts).split())
            
            # Create a unique ID for selection tracking
            item_id = f"{entry.get('id', date_str)}-{category}-{i}"
            
            # Pre-generate Tweet Text
            tweet_text = f"BigQuery ({date_str}) [{category}]: {text_content}"
            if len(tweet_text) > 230:
                tweet_text = tweet_text[:227] + "..."
            tweet_text += f"\n\nSource: {entry_link}\n#BigQuery #GCP"
            
            items.append({
                'id': item_id,
                'date': date_str,
                'category': category,
                'html_content': html_content,
                'text_content': text_content,
                'tweet_text': tweet_text,
                'link': entry_link
            })
            
    return items

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or not _cache["data"] or (current_time - _cache["last_fetched"] > CACHE_DURATION_SECS):
        try:
            _cache["data"] = parse_feed()
            _cache["last_fetched"] = current_time
        except Exception as e:
            return jsonify({"error": str(e)}), 500
            
    return jsonify({
        "last_fetched": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(_cache["last_fetched"])),
        "notes": _cache["data"]
    })

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
