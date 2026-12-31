# The platform base image already carries Alpine's security fixes.
FROM ghcr.io/cujarrett/base-nginx:1.31-alpine@sha256:e5fceb86de27f215b4ab986b168e7d1602a055e6f54c3b8f65131947638fb56c
WORKDIR /usr/share/nginx/html
COPY index.html favicon.svg apple-touch-icon.png cat.png ride.js hops.js ./
# The platform tells browsers to keep a .js file for a year.
# A version from the content in each link makes them fetch a changed script.
RUN v=$(cat ride.js hops.js | sha256sum | cut -c1-12) \
  && sed -i -E "s/(ride|hops)\.js(['\"])/\1.js?v=$v\2/" index.html ride.js
EXPOSE 80
