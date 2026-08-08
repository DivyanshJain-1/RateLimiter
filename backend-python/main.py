from fastapi import FastAPI, Request, HTTPException, Depends, Header
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, HttpUrl
import time
from user_agents import parse

from database import init_db, get_db
from short_code import encode
from rate_limiter import rate_limit, RateLimitException

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-RateLimit-Limit", "X-RateLimit-Remaining", "Retry-After"]
)

@app.on_event("startup")
def on_startup():
    init_db()

@app.exception_handler(RateLimitException)
async def rate_limit_exception_handler(request: Request, exc: RateLimitException):
    return JSONResponse(status_code=429, content=exc.body, headers=exc.headers)

# Limiters
create_limiter = rate_limit(capacity=10, refill_rate_per_sec=10/60.0)
redirect_limiter = rate_limit(capacity=60, refill_rate_per_sec=1.0)

class LinkCreate(BaseModel):
    longUrl: str

@app.post("/api/links")
def create_link(payload: LinkCreate, request: Request, rate_limit_res=Depends(create_limiter)):
    long_url = payload.longUrl
    if not long_url.startswith("http://") and not long_url.startswith("https://"):
        return JSONResponse(status_code=400, content={"error": "Provide a valid http(s) URL."})
        
    db = get_db()
    cursor = db.cursor()
    
    now = int(time.time() * 1000)
    
    # Insert placeholder
    cursor.execute('INSERT INTO links (code, long_url, created_at) VALUES (?, ?, ?)', ("_", long_url, now))
    last_id = cursor.lastrowid
    
    code = encode(last_id)
    cursor.execute('UPDATE links SET code = ? WHERE id = ?', (code, last_id))
    db.commit()
    
    short_url = f"{request.url.scheme}://{request.url.netloc}/{code}"
    
    response = JSONResponse(status_code=201, content={"code": code, "shortUrl": short_url, "longUrl": long_url})
    for k, v in request.state.rate_limit_headers.items():
        response.headers[k] = v
    return response

@app.get("/api/links")
def get_links():
    db = get_db()
    cursor = db.cursor()
    cursor.execute('''
        SELECT l.id, l.code, l.long_url as longUrl, l.created_at as createdAt,
               COUNT(c.id) as clicks
        FROM links l
        LEFT JOIN clicks c ON c.link_id = l.id
        GROUP BY l.id
        ORDER BY l.created_at DESC
    ''')
    rows = cursor.fetchall()
    return [dict(row) for row in rows]

@app.get("/api/links/{code}/analytics")
def get_analytics(code: str):
    db = get_db()
    cursor = db.cursor()
    cursor.execute('SELECT * FROM links WHERE code = ?', (code,))
    link = cursor.fetchone()
    
    if not link:
        return JSONResponse(status_code=404, content={"error": "Link not found"})
        
    cursor.execute('''
        SELECT date(clicked_at / 1000, 'unixepoch') as day, COUNT(*) as count
        FROM clicks WHERE link_id = ?
        GROUP BY day ORDER BY day ASC
    ''', (link['id'],))
    clicks_by_day = [dict(row) for row in cursor.fetchall()]
    
    cursor.execute('''
        SELECT COALESCE(browser, 'Unknown') as browser, COUNT(*) as count
        FROM clicks WHERE link_id = ? GROUP BY browser ORDER BY count DESC
    ''', (link['id'],))
    by_browser = [dict(row) for row in cursor.fetchall()]
    
    cursor.execute('''
        SELECT COALESCE(NULLIF(referrer, ''), 'Direct') as referrer, COUNT(*) as count
        FROM clicks WHERE link_id = ? GROUP BY referrer ORDER BY count DESC LIMIT 5
    ''', (link['id'],))
    by_referrer = [dict(row) for row in cursor.fetchall()]
    
    cursor.execute('SELECT COUNT(*) as c FROM clicks WHERE link_id = ?', (link['id'],))
    total_row = cursor.fetchone()
    total = total_row['c'] if total_row else 0
    
    return {
        "link": {"code": link['code'], "longUrl": link['long_url']},
        "total": total,
        "clicksByDay": clicks_by_day,
        "byBrowser": by_browser,
        "byReferrer": by_referrer
    }

@app.get("/{code}")
def redirect_link(code: str, request: Request, rate_limit_res=Depends(redirect_limiter)):
    db = get_db()
    cursor = db.cursor()
    cursor.execute('SELECT * FROM links WHERE code = ?', (code,))
    link = cursor.fetchone()
    
    if not link:
        return JSONResponse(status_code=404, content="Short link not found.")
        
    user_agent_string = request.headers.get('user-agent', '')
    user_agent = parse(user_agent_string)
    
    browser = user_agent.browser.family if user_agent.browser.family else 'Unknown'
    
    # Simplistic device type detection matching the Node.js ua-parser-js
    device_type = 'desktop'
    if user_agent.is_mobile:
        device_type = 'mobile'
    elif user_agent.is_tablet:
        device_type = 'tablet'
    elif user_agent.is_bot:
        device_type = 'bot'
        
    referrer = request.headers.get('referer', '')
    
    cursor.execute('''
        INSERT INTO clicks (link_id, clicked_at, referrer, browser, device)
        VALUES (?, ?, ?, ?, ?)
    ''', (link['id'], int(time.time() * 1000), referrer, browser, device_type))
    db.commit()
    
    return RedirectResponse(url=link['long_url'], status_code=302)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=4000)
