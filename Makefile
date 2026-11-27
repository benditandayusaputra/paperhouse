SHELL := /bin/sh
API_DIR := apps/api
ANCHOR ?= $(shell date +%F)
export DATABASE_URL ?= postgres://paperhouse:paperhouse@localhost:54329/paperhouse?sslmode=disable
LOAD_API_ENV := set -a; [ -f .env ] && . ./.env; set +a

.PHONY: dev db api web migrate migrate-down seed keygen gen-api test test-integration e2e lint hooks up down

dev: db
	$(MAKE) -j2 api web

db:
	docker compose up -d --wait db

api:
	cd $(API_DIR) && $(LOAD_API_ENV); go run ./cmd/api

web:
	pnpm --filter web dev

migrate: db
	cd $(API_DIR) && $(LOAD_API_ENV); go run ./cmd/api migrate up

migrate-down: db
	cd $(API_DIR) && $(LOAD_API_ENV); go run ./cmd/api migrate down

seed: db
	cd $(API_DIR) && $(LOAD_API_ENV); go run ./cmd/seed -anchor $(ANCHOR) -reset

keygen:
	cd $(API_DIR) && go run ./cmd/keygen -out .keys

gen-api:
	pnpm --filter web gen:api

test:
	cd $(API_DIR) && go test ./...
	pnpm --filter web test

test-integration: db
	cd $(API_DIR) && go test -tags=integration ./...

e2e:
	pnpm --filter web e2e

lint:
	cd $(API_DIR) && go vet ./...
	pnpm --filter web lint
	pnpm --filter web typecheck

up:
	docker compose up -d --build --wait

down:
	docker compose down

hooks:
	git config core.hooksPath .githooks
