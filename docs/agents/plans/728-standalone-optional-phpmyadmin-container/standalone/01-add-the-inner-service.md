# Add the inner service

Add the service to the inner stack, off unless its profile is enabled.

- Service `phpmyadmin`: `image: ${PHPMYADMIN_IMAGE}`, `profiles: [phpmyadmin]`, `restart: "no"`, the bounded logging anchor, `depends_on` `mysql` healthy, `ports: "8081:80"`.
- Environment, as literals: `PMA_HOST=mysql`, `PMA_PORT=3306`. Never set `PMA_USER`, `PMA_PASSWORD` or any MySQL password: with no `PMA_USER`, the image uses its login page.
- Nothing may depend on this service.
- Block `root`: mount a read-only `./phpmyadmin` folder at `/etc/phpmyadmin/conf.d`. The image's `config.inc.php` includes every `*.php` there after defining the servers. The file sets `AllowRoot` to `false` for every entry of `$cfg['Servers']`.
- Dockerfile: read the pin with `pin phpmyadmin` and write `PHPMYADMIN_IMAGE` to `/vault/.env`. `COPY standalone/vault/ /vault/` already brings the configuration file. The offline stage needs no change: it strips the digest like the others.
- Update the header comments of the compose file (image variables, and that `COMPOSE_PROFILES` comes from the client).

## Files to Change

- `standalone/vault/docker-compose.yml` — the service and comments
- `standalone/vault/phpmyadmin/kerghan.php` — new, `AllowRoot` set to `false`
- `dockerfiles/kerghan_standalone/Dockerfile` — `PHPMYADMIN_IMAGE` in `/vault/.env`
