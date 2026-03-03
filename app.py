import os
from flask import Flask, request, jsonify, session
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from flask_cors import CORS
import bcrypt
import requests
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
app.config['SECRET_KEY'] = 'cinepulse-secret-key-123'  # In production, use environment variable
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///cinepulse.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['REMEMBER_COOKIE_DURATION'] = 365 * 24 * 60 * 60  # 1 year

db = SQLAlchemy(app)
CORS(app, supports_credentials=True)

login_manager = LoginManager()
login_manager.init_app(app)

# Database Models
class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password = db.Column(db.String(200), nullable=False)
    name = db.Column(db.String(100), unique=True, nullable=False)

class Rating(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    tmdb_id = db.Column(db.Integer, nullable=False)
    rating = db.Column(db.Integer, nullable=False) # 1: Trash, 2: OK, 3: Peak
    media_type = db.Column(db.String(20), nullable=False, server_default='movie')
    review = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    __table_args__ = (db.UniqueConstraint('user_id', 'tmdb_id', name='_user_tmdb_uc'),)

class Watchlist(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    tmdb_id = db.Column(db.Integer, nullable=False)
    media_type = db.Column(db.String(20), nullable=False) # 'movie' or 'tv'
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    __table_args__ = (db.UniqueConstraint('user_id', 'tmdb_id', name='_user_watchlist_uc'),)

@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))

# TMDB Proxy Configuration
TMDB_API_KEY = os.getenv("TMDB_API_KEY", "3500f76300f9f3779a62135cee12e8b1")
TMDB_BASE_URL = "https://api.themoviedb.org/3"

# Auth Routes
@app.route('/api/auth/signup', methods=['POST'])
def signup():
    data = request.json
    email = data.get('email')
    password = data.get('password')
    name = data.get('username')
    remember = data.get('remember', False)

    if not email or not password or not name:
        return jsonify({"error": "Email, password and username are required"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Email already registered"}), 400
    
    if User.query.filter_by(name=name).first():
        return jsonify({"error": "Username already taken"}), 400

    hashed_password = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    new_user = User(email=email, password=hashed_password, name=name)
    db.session.add(new_user)
    db.session.commit()

    login_user(new_user, remember=remember)
    return jsonify({"id": new_user.id, "email": new_user.email, "name": new_user.name})

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email')
    password = data.get('password')
    remember = data.get('remember', False)

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    user = User.query.filter_by(email=email).first()

    if not user:
        return jsonify({"error": "User not found. Please sign up."}), 404
    
    if not bcrypt.checkpw(password.encode('utf-8'), user.password.encode('utf-8')):
        return jsonify({"error": "Invalid password"}), 401

    login_user(user, remember=remember)
    return jsonify({"id": user.id, "email": user.email, "name": user.name})

@app.route('/api/auth/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    return jsonify({"success": True})

@app.route('/api/auth/me', methods=['GET'])
def get_current_user():
    if current_user.is_authenticated:
        return jsonify({"id": current_user.id, "email": current_user.email, "name": current_user.name})
    return jsonify({"error": "Not logged in"}), 401

@app.route('/api/ratings/<int:tmdb_id>', methods=['GET'])
def get_ratings(tmdb_id):
    user_id = request.args.get('userId')
    all_ratings = Rating.query.filter_by(tmdb_id=tmdb_id).all()
    
    # 1: Trash, 2: OK, 3: Peak
    distribution = [0, 0, 0]
    for r in all_ratings:
        if 1 <= r.rating <= 3:
            distribution[r.rating - 1] += 1
            
    user_rating = None
    if user_id:
        user_rating_row = Rating.query.filter_by(tmdb_id=tmdb_id, user_id=int(user_id)).first()
        if user_rating_row:
            user_rating = user_rating_row.rating

    return jsonify({
        "distribution": distribution,
        "total": len(all_ratings),
        "userRating": user_rating
    })

@app.route('/api/ratings', methods=['POST'])
def post_rating():
    data = request.json
    user_id = data.get('userId')
    tmdb_id = data.get('tmdbId')
    rating = data.get('rating') # 1, 2, or 3
    review = data.get('review', "")
    media_type = data.get('mediaType', 'movie')

    existing = Rating.query.filter_by(user_id=user_id, tmdb_id=tmdb_id).first()
    if existing:
        existing.rating = rating
        existing.review = review
        existing.media_type = media_type
    else:
        new_rating = Rating(user_id=user_id, tmdb_id=tmdb_id, rating=rating, review=review, media_type=media_type)
        db.session.add(new_rating)
    
    db.session.commit()
    
    # Automatically remove from watchlist if it exists
    Watchlist.query.filter_by(user_id=user_id, tmdb_id=tmdb_id).delete()
    db.session.commit()
    
    return jsonify({"success": True})

@app.route('/api/users/<int:user_id>/ratings', methods=['GET'])
def get_user_ratings(user_id):
    ratings = Rating.query.filter_by(user_id=user_id).order_by(Rating.created_at.desc()).all()
    return jsonify([{
        "tmdbId": r.tmdb_id,
        "mediaType": r.media_type,
        "rating": r.rating,
        "review": r.review,
        "createdAt": r.created_at.isoformat()
    } for r in ratings])

@app.route('/api/watchlist', methods=['GET'])
def get_watchlist():
    user_id = request.args.get('userId')
    if not user_id:
        return jsonify({"error": "User ID required"}), 400
    
    items = Watchlist.query.filter_by(user_id=int(user_id)).order_by(Watchlist.created_at.desc()).all()
    return jsonify([{
        "tmdbId": item.tmdb_id,
        "mediaType": item.media_type
    } for item in items])

@app.route('/api/watchlist', methods=['POST'])
def update_watchlist():
    data = request.json
    user_id = data.get('userId')
    tmdb_id = data.get('tmdbId')
    media_type = data.get('mediaType')
    action = data.get('action') # 'add' or 'remove'

    if action == 'add':
        existing = Watchlist.query.filter_by(user_id=user_id, tmdb_id=tmdb_id).first()
        if not existing:
            item = Watchlist(user_id=user_id, tmdb_id=tmdb_id, media_type=media_type)
            db.session.add(item)
    elif action == 'remove':
        Watchlist.query.filter_by(user_id=user_id, tmdb_id=tmdb_id).delete()
    
    db.session.commit()
    return jsonify({"success": True})

@app.route('/api/watchlist/check', methods=['GET'])
def check_watchlist():
    user_id = request.args.get('userId')
    tmdb_id = request.args.get('tmdbId')
    if not user_id or not tmdb_id:
        return jsonify({"inWatchlist": False})
    
    existing = Watchlist.query.filter_by(user_id=int(user_id), tmdb_id=int(tmdb_id)).first()
    return jsonify({"inWatchlist": existing is not None})

# TMDB Proxy
@app.route('/api/tmdb/<path:endpoint>', methods=['GET'])
def tmdb_proxy(endpoint):
    params = request.args.to_dict()
    params['api_key'] = TMDB_API_KEY
    
    url = f"{TMDB_BASE_URL}/{endpoint}"
    response = requests.get(url, params=params)
    return jsonify(response.json()), response.status_code

# Create Database tables
with app.app_context():
    db.create_all()

if __name__ == '__main__':
    app.run(port=5000, debug=True)
