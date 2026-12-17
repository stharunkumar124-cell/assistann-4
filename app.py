
import re
import uuid
from pathlib import Path

import pymupdf as fitz

from flask import Flask, request, jsonify
from flask_cors import CORS

from flask_jwt_extended import (
    JWTManager,
    create_access_token,
    jwt_required,
    get_jwt_identity
)

from werkzeug.utils import secure_filename

from config import Config
from models import db, User, Document, ChatMessage
from ai_service import retrieve, ask_model, NOT_FOUND


def create_app():

    app = Flask(__name__)
    app.config.from_object(Config)

    # CORS: allow the configured frontend origin(s) and common local aliases.
    configured_origins = app.config.get("FRONTEND_ORIGINS", [])
    origins = set(configured_origins)
    for origin in list(origins):
        if "localhost" in origin:
            origins.add(origin.replace("localhost", "127.0.0.1"))
        if "127.0.0.1" in origin:
            origins.add(origin.replace("127.0.0.1", "localhost"))

    CORS(
        app,
        origins=list(origins),
        supports_credentials=True,
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "DELETE", "OPTIONS"]
    )

    # Initialize extensions
    db.init_app(app)
    JWTManager(app)

    upload_folder = Path(
        app.config["UPLOAD_FOLDER"]
    )

    upload_folder.mkdir(
        parents=True,
        exist_ok=True
    )

    Path(app.instance_path).mkdir(
        parents=True,
        exist_ok=True
    )

    with app.app_context():
        db.create_all()

    def current_user_id():
        return int(get_jwt_identity())

    def document_json(doc):
        return {
            "id": doc.id,
            "filename": doc.filename,
            "page_count": doc.page_count,
            "created_at": (
                doc.created_at.isoformat()
                if doc.created_at else None
            )
        }

    # Health check
    @app.get("/api/health")
    def health():
        return jsonify({
            "status": "ok"
        })

    # Registration
    @app.post("/api/auth/register")
    def register():

        data = request.get_json(silent=True) or {}

        name = data.get("name", "")
        email = data.get("email", "")
        password = data.get("password", "")

        if not all(
            isinstance(value, str)
            for value in (name, email, password)
        ):
            return jsonify({
                "error": "Invalid registration details."
            }), 400

        name = name.strip()
        email = email.strip().lower()

        if (
            not name
            or len(name) > 100
            or not re.fullmatch(
                r"[^@\s]+@[^@\s]+\.[^@\s]+",
                email
            )
            or len(email) > 180
            or len(password) < 8
        ):
            return jsonify({
                "error": "Enter a valid name and email, and a password of at least 8 characters."
            }), 400

        if User.query.filter_by(
            email=email
        ).first():

            return jsonify({
                "error": "An account with this email already exists."
            }), 409

        user = User(
            name=name,
            email=email
        )

        user.set_password(password)

        db.session.add(user)
        db.session.commit()

        token = create_access_token(
            identity=str(user.id)
        )

        return jsonify({
            "token": token,
            "user": {
                "id": user.id,
                "name": user.name,
                "email": user.email
            }
        }), 201

    # Login
    @app.post("/api/auth/login")
    def login():

        data = request.get_json(silent=True) or {}

        email = data.get("email", "")
        password = data.get("password", "")

        if not isinstance(email, str) or not isinstance(password, str):
            return jsonify({
                "error": "Email and password are required."
            }), 400

        user = User.query.filter_by(
            email=email.strip().lower()
        ).first()

        if not user or not user.check_password(password):
            return jsonify({
                "error": "Incorrect email or password."
            }), 401

        return jsonify({
            "token": create_access_token(
                identity=str(user.id)
            ),
            "user": {
                "id": user.id,
                "name": user.name,
                "email": user.email
            }
        })

    # Current user
    @app.get("/api/me")
    @jwt_required()
    def me():

        user = db.session.get(
            User,
            current_user_id()
        )

        if not user:
            return jsonify({
                "error": "User not found."
            }), 404

        return jsonify({
            "id": user.id,
            "name": user.name,
            "email": user.email
        })

    # Upload PDF
    @app.post("/api/documents")
    @jwt_required()
    def upload_document():

        uploaded = request.files.get("file")

        if not uploaded or not uploaded.filename:
            return jsonify({
                "error": "Choose a PDF file."
            }), 400

        if not uploaded.filename.lower().endswith(".pdf"):
            return jsonify({
                "error": "Only PDF files are supported."
            }), 400

        user_id = current_user_id()

        filename = (
            secure_filename(uploaded.filename)
            or "document.pdf"
        )

        stored_name = f"{uuid.uuid4().hex}.pdf"

        user_dir = (
            upload_folder / str(user_id)
        )

        user_dir.mkdir(
            parents=True,
            exist_ok=True
        )

        path = user_dir / stored_name

        uploaded.save(path)

        pdf = None

        try:

            pdf = fitz.open(path)

            if pdf.is_encrypted:
                raise ValueError(
                    "Password-protected PDFs are not supported."
                )

            page_parts = []

            for page_number, page in enumerate(
                pdf,
                start=1
            ):

                text = page.get_text("text").strip()

                page_parts.append(
                    f"\n---PAGE:{page_number}---\n{text}"
                )

            extracted_text = "\n".join(
                page_parts
            ).strip()

            page_count = len(pdf)

            if page_count == 0 or len(extracted_text) < 40:
                raise ValueError(
                    "No readable text found. This may be a scanned PDF. OCR is not included."
                )

        except Exception as exc:

            path.unlink(missing_ok=True)

            message = (
                str(exc)
                if isinstance(exc, ValueError)
                else "Could not read this PDF."
            )

            return jsonify({
                "error": message
            }), 400

        finally:

            if pdf is not None:
                pdf.close()

        doc = Document(
            user_id=user_id,
            filename=filename,
            stored_name=stored_name,
            page_count=page_count,
            extracted_text=extracted_text
        )

        db.session.add(doc)
        db.session.commit()

        return jsonify(
            document_json(doc)
        ), 201

    # List documents
    @app.get("/api/documents")
    @jwt_required()
    def list_documents():

        docs = Document.query.filter_by(
            user_id=current_user_id()
        ).order_by(
            Document.created_at.desc()
        ).all()

        return jsonify([
            document_json(doc)
            for doc in docs
        ])

    # Delete document
    @app.delete("/api/documents/<int:doc_id>")
    @jwt_required()
    def delete_document(doc_id):

        user_id = current_user_id()

        doc = Document.query.filter_by(
            id=doc_id,
            user_id=user_id
        ).first()

        if not doc:
            return jsonify({
                "error": "Document not found."
            }), 404

        path = (
            upload_folder
            / str(user_id)
            / doc.stored_name
        )

        path.unlink(missing_ok=True)

        ChatMessage.query.filter_by(
            document_id=doc.id,
            user_id=user_id
        ).delete()

        db.session.delete(doc)
        db.session.commit()

        return jsonify({
            "success": True
        })

    # AI Chat
    @app.post("/api/chat")
    @jwt_required()
    def chat():

        data = request.get_json(silent=True) or {}

        question = data.get("question", "")
        provider = data.get("provider", "openai")
        doc_id = data.get("document_id")

        if (
            not isinstance(question, str)
            or not question.strip()
            or doc_id is None
        ):
            return jsonify({
                "error": "Select a PDF and enter a question."
            }), 400

        if not isinstance(provider, str):
            return jsonify({
                "error": "Unsupported AI provider."
            }), 400

        provider = provider.strip().lower()
        question = question.strip()

        if provider not in ("openai", "gemini"):
            return jsonify({
                "error": "Unsupported AI provider."
            }), 400

        try:
            doc_id = int(doc_id)
        except (TypeError, ValueError):
            return jsonify({
                "error": "Invalid document ID."
            }), 400

        user_id = current_user_id()

        doc = Document.query.filter_by(
            id=doc_id,
            user_id=user_id
        ).first()

        if not doc:
            return jsonify({
                "error": "PDF not found in your account."
            }), 404

        # Retrieve PDF evidence
        evidence = retrieve(
            question,
            doc.extracted_text,
            app.config["RETRIEVAL_THRESHOLD"]
        )

        if not evidence:

            answer = NOT_FOUND

        else:

            previous = (
                ChatMessage.query
                .filter_by(
                    user_id=user_id,
                    document_id=doc.id
                )
                .order_by(
                    ChatMessage.created_at.desc()
                )
                .limit(6)
                .all()
            )

            history = [
                {
                    "role": item.role,
                    "content": item.content
                }
                for item in reversed(previous)
            ]

            try:

                answer = ask_model(
                    provider,
                    question,
                    evidence,
                    app.config,
                    history=history
                )

            except Exception:

                app.logger.exception(
                    "AI model request failed"
                )

                return jsonify({
                    "error": "AI service failed. Check your API key and model configuration."
                }), 502

        # Save chat
        user_msg = ChatMessage(
            user_id=user_id,
            document_id=doc.id,
            role="user",
            content=question,
            model=provider
        )

        bot_msg = ChatMessage(
            user_id=user_id,
            document_id=doc.id,
            role="assistant",
            content=answer,
            model=provider
        )

        db.session.add_all([
            user_msg,
            bot_msg
        ])

        db.session.commit()

        return jsonify({
            "answer": answer,
            "sources": [
                {
                    "page": item["page"],
                    "score": round(
                        float(item["score"]),
                        4
                    )
                }
                for item in evidence
            ] if answer != NOT_FOUND else [],
            "model": provider,
            "message_id": bot_msg.id
        })

    # Chat history
    @app.get("/api/history")
    @jwt_required()
    def history():

        doc_id = request.args.get(
            "document_id",
            type=int
        )

        query = ChatMessage.query.filter_by(
            user_id=current_user_id()
        )

        if doc_id is not None:
            query = query.filter_by(
                document_id=doc_id
            )

        messages = query.order_by(
            ChatMessage.created_at.asc()
        ).limit(300).all()

        return jsonify([
            {
                "id": message.id,
                "document_id": message.document_id,
                "role": message.role,
                "content": message.content,
                "model": message.model,
                "created_at": (
                    message.created_at.isoformat()
                    if message.created_at else None
                )
            }
            for message in messages
        ])

    # Upload size error
    @app.errorhandler(413)
    def file_too_large(error):
        return jsonify({
            "error": "File is too large. Maximum upload size is 15 MB."
        }), 413

    return app


app = create_app()


if __name__ == "__main__":

    print("Study Assistant Backend Starting...")

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False,
        use_reloader=False
    )
