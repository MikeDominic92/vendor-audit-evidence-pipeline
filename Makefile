# Reviewer contract: `make verify` runs every offline gate; `make verify-pg` adds PostgreSQL 16 parity.
.PHONY: verify verify-pg sync test eval check seed frontend parity web e2e arch api clean

PORT ?= 4186

verify: sync test eval frontend parity check

sync:
	uv sync --locked --all-extras

test:
	uv run pytest -q -rs

eval:
	uv run python evals/run_eval.py

check:
	uv run python scripts/check_confidentiality.py

seed:
	uv run python scripts/generate_seed.py
	uv run python -m backend.app.tines
	uv run python scripts/build_parity_fuzz.py
	uv run python evals/run_eval.py

frontend:
	cd frontend && npm ci && npm run typecheck && npm run build
	@test -z "$$(find frontend/dist -name '*.map')" || (echo "sourcemap found in dist" && exit 1)

parity:
	cd frontend && npm run parity

web: frontend
	cd frontend && npm run preview -- --port $(PORT)

e2e:
	cd e2e && npm ci && npx playwright test

arch:
	cd e2e && node render-arch.mjs

api:
	uv run uvicorn backend.app.main:app --host 127.0.0.1 --port 8000

verify-pg:
	docker compose up --build --wait
	REQUIRE_PG=1 DATABASE_URL=postgresql+psycopg://vendoraudit:vendoraudit@127.0.0.1:5432/vendoraudit uv run --extra pg pytest -m pg -q

clean:
	rm -rf frontend/dist e2e/test-results .pytest_cache vendoraudit.db
