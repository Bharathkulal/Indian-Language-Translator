from flask import Flask, jsonify, render_template, request
from deep_translator import GoogleTranslator
from deep_translator.exceptions import (
    BaseError as TranslatorError,
    LanguageNotSupportedException,
    NotValidLength,
    NotValidPayload,
    RequestError,
    TooManyRequests,
    TranslationNotFound,
)
import requests

app = Flask(__name__)

MAX_CHARS = 1000
MAX_CACHE_SIZE = 256
DEFAULT_SOURCE = "en"
DEFAULT_TARGET = "kn"

# Simple in-memory cache to avoid repeat requests for the same text.
TRANSLATION_CACHE = {}

# Languages requested for the translator.
REQUESTED_LANGUAGES = [
    {"code": "en", "name": "English", "native": "English", "dir": "ltr"},
    {"code": "kn", "name": "Kannada", "native": "ಕನ್ನಡ", "dir": "ltr"},
    {"code": "hi", "name": "Hindi", "native": "हिन्दी", "dir": "ltr"},
    {"code": "mr", "name": "Marathi", "native": "मराठी", "dir": "ltr"},
    {"code": "ta", "name": "Tamil", "native": "தமிழ்", "dir": "ltr"},
    {"code": "te", "name": "Telugu", "native": "తెలుగు", "dir": "ltr"},
    {"code": "ml", "name": "Malayalam", "native": "മലയാളം", "dir": "ltr"},
    {"code": "gom", "name": "Konkani", "native": "कोंकणी", "dir": "ltr"},
    {"code": "ur", "name": "Urdu", "native": "اردو", "dir": "rtl"},
]


def load_languages():
    """Verify each language code against the installed deep-translator version."""
    try:
        supported_map = GoogleTranslator().get_supported_languages(as_dict=True)
        supported_codes = set(supported_map.values())
    except Exception:
        # Fall back to marking all requested codes as supported if lookup fails.
        supported_codes = {lang["code"] for lang in REQUESTED_LANGUAGES}

    languages = []
    unsupported_notes = []

    for lang in REQUESTED_LANGUAGES:
        is_supported = lang["code"] in supported_codes
        entry = dict(lang)
        entry["supported"] = is_supported
        if not is_supported:
            entry["reason"] = (
                f"{lang['name']} ({lang['code']}) is not supported by the installed "
                "deep-translator version."
            )
            unsupported_notes.append(entry["reason"])
        languages.append(entry)

    return languages, unsupported_notes


LANGUAGES, UNSUPPORTED_NOTES = load_languages()
SUPPORTED_CODES = {lang["code"] for lang in LANGUAGES if lang["supported"]}


def translate_multiline(text, source, target):
    """Translate text accurately while preserving empty lines and original order."""
    cache_key = (source, target, text)
    if cache_key in TRANSLATION_CACHE:
        return TRANSLATION_CACHE[cache_key]

    translator = GoogleTranslator(source=source, target=target)
    lines = text.split("\n")
    non_empty_indices = [i for i, line in enumerate(lines) if line.strip() != ""]

    # Translate all non-empty lines in ONE request when possible to avoid 429 limits.
    if len(non_empty_indices) == 1:
        idx = non_empty_indices[0]
        result = translator.translate(lines[idx])
        if result is None:
            raise TranslationNotFound(lines[idx])
        lines[idx] = result
        translated = "\n".join(lines)
    else:
        combined = "\n".join(lines[i] for i in non_empty_indices)
        combined_result = translator.translate(combined)
        if combined_result is None:
            raise TranslationNotFound(combined)

        result_lines = combined_result.split("\n")
        if len(result_lines) == len(non_empty_indices):
            for idx, translated_line in zip(non_empty_indices, result_lines):
                lines[idx] = translated_line
            translated = "\n".join(lines)
        else:
            # Fallback: translate non-empty lines one by one if line counts differ.
            translated_lines = []
            for line in lines:
                if line.strip() == "":
                    translated_lines.append("")
                    continue
                result = translator.translate(line)
                if result is None:
                    raise TranslationNotFound(line)
                translated_lines.append(result)
            translated = "\n".join(translated_lines)

    if len(TRANSLATION_CACHE) >= MAX_CACHE_SIZE:
        TRANSLATION_CACHE.pop(next(iter(TRANSLATION_CACHE)))
    TRANSLATION_CACHE[cache_key] = translated
    return translated


@app.route("/")
def index():
    """Render the translator homepage."""
    return render_template(
        "index.html",
        languages=LANGUAGES,
        unsupported_notes=UNSUPPORTED_NOTES,
        default_source=DEFAULT_SOURCE,
        default_target=DEFAULT_TARGET,
        max_chars=MAX_CHARS,
    )


@app.route("/translate", methods=["POST"])
def translate():
    """Validate the request and return the translated text as JSON."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request format. Please try again."}), 400

    raw_text = data.get("text")
    source = data.get("source")
    target = data.get("target")

    # Validate text input.
    if not isinstance(raw_text, str):
        return jsonify({"error": "Please enter valid text to translate."}), 400

    # Normalize line endings so Windows/Mac/Linux newlines behave the same.
    text = raw_text.replace("\r\n", "\n").replace("\r", "\n")

    if text.strip() == "":
        return jsonify({"error": "Please enter some text to translate."}), 400

    if len(text) > MAX_CHARS:
        return (
            jsonify(
                {"error": f"Text is too long. Maximum allowed length is {MAX_CHARS} characters."}
            ),
            400,
        )

    # Validate language selections.
    if not isinstance(source, str) or not isinstance(target, str):
        return jsonify({"error": "Please select both source and target languages."}), 400

    source = source.strip().lower()
    target = target.strip().lower()

    if source not in SUPPORTED_CODES or target not in SUPPORTED_CODES:
        return jsonify({"error": "One of the selected languages is not supported."}), 400

    if source == target:
        return (
            jsonify({"error": "Source and target languages cannot be the same."}),
            400,
        )

    # Perform translation with friendly error messages.
    try:
        translated = translate_multiline(text, source, target)
        return jsonify({"translation": translated})
    except (requests.exceptions.ConnectionError, requests.exceptions.Timeout):
        return (
            jsonify(
                {
                    "error": (
                        "Cannot reach the translation service. "
                        "Please check your internet connection and try again."
                    )
                }
            ),
            503,
        )
    except LanguageNotSupportedException:
        return jsonify({"error": "One of the selected languages is not supported."}), 400
    except TooManyRequests:
        return (
            jsonify(
                {
                    "error": (
                        "Google Translate is temporarily rate-limiting requests from "
                        "your network (HTTP 429). Please wait a few minutes or switch "
                        "networks (for example, a mobile hotspot) and try again."
                    )
                }
            ),
            429,
        )
    except (NotValidLength, NotValidPayload):
        return jsonify({"error": "Please check your text and try again."}), 400
    except (TranslationNotFound, RequestError, TranslatorError):
        return (
            jsonify(
                {
                    "error": (
                        "The translation service could not translate your text right now. "
                        "Please try again."
                    )
                }
            ),
            502,
        )
    except Exception:
        # Never expose internal traceback details to the browser.
        return (
            jsonify(
                {
                    "error": (
                        "Something went wrong while translating. Please try again later."
                    )
                }
            ),
            500,
        )


@app.errorhandler(404)
def not_found(_error):
    if request.path.startswith("/translate"):
        return jsonify({"error": "Endpoint not found."}), 404
    return render_template(
        "index.html",
        languages=LANGUAGES,
        unsupported_notes=UNSUPPORTED_NOTES,
        default_source=DEFAULT_SOURCE,
        default_target=DEFAULT_TARGET,
        max_chars=MAX_CHARS,
    ), 404


@app.errorhandler(405)
def method_not_allowed(_error):
    return jsonify({"error": "Method not allowed."}), 405


if __name__ == "__main__":
    app.run(debug=False)
