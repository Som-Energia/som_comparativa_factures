#!/bin/sh
set -eu

# Named volumes are empty on their first use and would otherwise hide the
# configuration and assets baked into the image.
if [ ! -f /app/config/pricing.json ]; then
    cp -a /seed-config/. /app/config/
fi

# Apply targeted schema migrations without replacing user-managed templates.
python /app/migrate_templates.py

# Existing volumes keep user-managed templates, so seed only the new v3 draft.
if [ ! -d /app/config/pdf_templates/comparison/versions/v3 ]; then
    mkdir -p /app/config/pdf_templates/comparison/versions
    cp -a /seed-config/pdf_templates/comparison/versions/v3 /app/config/pdf_templates/comparison/versions/
fi

if [ ! -d /app/assets/pdf_templates ]; then
    cp -a /seed-assets/. /app/assets/
fi

if [ ! -d /app/assets/pdf_templates/comparison/versions/v3 ]; then
    mkdir -p /app/assets/pdf_templates/comparison/versions
    cp -a /seed-assets/pdf_templates/comparison/versions/v3 /app/assets/pdf_templates/comparison/versions/
fi

mkdir -p /app/assets/reference
for reference in /seed-reference/reference/*; do
    target="/app/assets/reference/$(basename "$reference")"
    # Bundled PDF masters follow the image version, including in existing volumes.
    # Fonts are seeded only once; editable templates are managed separately above.
    if [ "${reference##*.}" = "pdf" ] || [ ! -f "$target" ]; then
        cp -a "$reference" "$target"
    fi
done

exec "$@"
