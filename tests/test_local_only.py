"""STENOAI_LOCAL_ONLY: no configured cloud service is used (app/clinical-ipc.js)."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from src.config import Config
from src.summarizer import OllamaSummarizer


class LocalOnlyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name) / "config.json"
        path.write_text(json.dumps({"ai_provider": "cloud", "transcription_engine": "openai-asr"}))
        self.config = Config(path)

    def test_cloud_settings_are_used_only_when_allowed(self):
        with patch.dict(os.environ, {"STENOAI_LOCAL_ONLY": "1"}):
            self.assertEqual(self.config.get_ai_provider(), "local")
            self.assertEqual(self.config.get_transcription_engine(), "parakeet")
        with patch.dict(os.environ):
            os.environ.pop("STENOAI_LOCAL_ONLY", None)
            self.assertEqual(self.config.get_ai_provider(), "cloud")
            self.assertEqual(self.config.get_transcription_engine(), "openai-asr")

    def test_a_model_on_ollamas_servers_is_refused(self):
        with patch.dict(os.environ, {"STENOAI_LOCAL_ONLY": "1"}), \
                patch("src.summarizer.OLLAMA_AVAILABLE", True), \
                patch.object(OllamaSummarizer, "_ensure_ollama_ready") as ready:
            with self.assertRaisesRegex(ValueError, "outside services are off"):
                OllamaSummarizer("gpt-oss:120b-cloud", config=self.config)
            ready.assert_not_called()


if __name__ == "__main__":
    unittest.main()
