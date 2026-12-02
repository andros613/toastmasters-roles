.PHONY: install dev test e2e build schema check-all

install:
	cd web && npm ci && npx playwright install chromium

dev:
	cd web && npm run dev

test:
	cd web && npm test

e2e:
	cd web && npm run e2e

build:
	cd web && npm run build

schema:
	cd web && npm run schema

check-all: test build e2e
