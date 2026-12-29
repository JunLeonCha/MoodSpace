FROM elixir:1.18.4-otp-27 AS base
RUN apt-get update && apt-get install -y --no-install-recommends imagemagick ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN mix local.hex --force && mix local.rebar --force
COPY mix.exs mix.lock ./
COPY config config
RUN mix deps.get

FROM base AS test
ENV MIX_ENV=test
RUN mix deps.compile
COPY lib lib
COPY priv priv
COPY test test
COPY .formatter.exs .
CMD ["mix", "precommit"]

FROM base AS build
ENV MIX_ENV=prod
RUN mix deps.compile
COPY lib lib
COPY priv priv
RUN mix compile --warnings-as-errors && mix release

FROM elixir:1.18.4-otp-27 AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends imagemagick ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=nobody:nogroup /app/_build/prod/rel/moodspace ./
USER nobody
ENV PHX_SERVER=true
EXPOSE 4000
CMD ["bin/moodspace", "start"]
