# Contributing to TradeHub

## Development Setup

1. **Prerequisites**: Node.js 18+, Python 3.10+, MetaTrader 5 terminal
2. **Install**: `npm install`
3. **Database**: `npm run db:push`
4. **Dev server**: `npm run dev`

## Code Quality

- **TypeScript**: Run `npm run typecheck` before committing. No `any` types unless absolutely necessary.
- **Linting**: Run `npm run lint` — ESLint with Next.js config.
- **Tests**: Run `npm test` — Vitest test suite. Add tests for any new logic.
- **Coverage**: Run `npm run test:coverage` for coverage report.

## Commit Conventions

Use clear, descriptive commit messages:
- `feat: add X feature`
- `fix: correct Y bug`
- `refactor: improve Z structure`
- `test: add tests for A`
- `docs: update README`

## Pull Request Process

1. Ensure all tests pass (`npm test`)
2. Ensure no type errors (`npm run typecheck`)
3. Ensure no lint errors (`npm run lint`)
4. Update documentation if needed
5. Request review from a maintainer
