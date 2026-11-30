from pathlib import Path
import subprocess


def test_restart_refreshes_bundled_masters_without_overwriting_user_templates(tmp_path):
    app = tmp_path / "app"
    templates = app / "config/pdf_templates/comparison/versions/v3"
    templates.mkdir(parents=True)
    user_template = templates / "content.yaml"
    user_template.write_text("custom content")
    pricing = app / "config/pricing.json"
    pricing.write_text('{"custom": true}')
    (app / "assets/pdf_templates/comparison/versions/v3").mkdir(parents=True)
    references = app / "assets/reference"
    references.mkdir()
    old_master = references / "comparison-v3-ca.pdf"
    old_master.write_bytes(b"old large master")
    font = references / "Outfit-regular.ttf"
    font.write_bytes(b"existing font")
    (app / "migrate_templates.py").write_text("")

    seed = tmp_path / "seed-reference/reference"
    seed.mkdir(parents=True)
    (seed / old_master.name).write_bytes(b"optimized master")
    (seed / "comparison-v3-es.pdf").write_bytes(b"new master")
    (seed / font.name).write_bytes(b"bundled font")
    entrypoint = Path(__file__).resolve().parents[1] / "docker-entrypoint.sh"
    isolated_entrypoint = tmp_path / "entrypoint.sh"
    isolated_entrypoint.write_text(
        entrypoint.read_text().replace("/app/", f"{app}/").replace(
            "/seed-reference/", f"{tmp_path}/seed-reference/"
        )
    )

    for _ in range(2):
        subprocess.run(["sh", str(isolated_entrypoint), "true"], check=True)
        assert old_master.read_bytes() == b"optimized master"
        assert (references / "comparison-v3-es.pdf").read_bytes() == b"new master"
        assert font.read_bytes() == b"existing font"
        assert user_template.read_text() == "custom content"
        assert pricing.read_text() == '{"custom": true}'
