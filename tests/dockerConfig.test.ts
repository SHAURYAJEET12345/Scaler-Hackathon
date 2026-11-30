import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const dockerfile = readFileSync(path.join(root, 'Dockerfile'), 'utf8');
const compose = readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
const dockerignore = readFileSync(path.join(root, '.dockerignore'), 'utf8').split(/\r?\n/);
const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>;
};

describe('Docker deployment configuration', () => {
  it('builds the client and includes the production server runtime', () => {
    expect(dockerfile).toMatch(/^FROM node:20-alpine AS build$/m);
    expect(dockerfile).toMatch(/COPY src \.\/src/);
    expect(dockerfile).toMatch(/RUN npm run build/);
    expect(dockerfile).toMatch(/^FROM node:20-alpine AS runtime$/m);
    expect(dockerfile).toMatch(/COPY --from=build \/app\/dist \.\/dist/);
    expect(dockerfile).toMatch(/COPY server \.\/server/);
    expect(dockerfile).toMatch(/CMD \["node_modules\/\.bin\/tsx", "server\/index\.ts"\]/);
    expect(packageJson.dependencies?.tsx).toBeDefined();
  });

  it('configures the same application port and a container health check', () => {
    expect(dockerfile).toMatch(/ENV PORT=3000/);
    expect(dockerfile).toMatch(/EXPOSE 3000/);
    expect(dockerfile).toMatch(/wget .*http:\/\/127\.0\.0\.1:3000\/health/);
    expect(compose).toMatch(/- '3000:3000'/);
    expect(compose).toMatch(/OPENAI_API_KEY: \$\{OPENAI_API_KEY:-\}/);
    expect(compose).not.toMatch(/env_file/);
  });

  it('excludes local credentials and generated dependencies from the build context', () => {
    expect(dockerignore).toContain('.env');
    expect(dockerignore).toContain('.env.*');
    expect(dockerignore).toContain('node_modules');
    expect(dockerignore).toContain('dist');
  });
});