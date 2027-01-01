# The platform base image already carries Alpine's security fixes.
FROM ghcr.io/cujarrett/base-nginx:1.31-alpine@sha256:e5fceb86de27f215b4ab986b168e7d1602a055e6f54c3b8f65131947638fb56c
WORKDIR /usr/share/nginx/html
COPY index.html favicon.svg apple-touch-icon.png cat.png ride.js ./
# The platform tells browsers to keep a .js file for a year.
# A version from the content in the link makes them fetch a changed script.
RUN v=$(sha256sum ride.js | cut -c1-12) && sed -i "s/ride\.js\"/ride.js?v=$v\"/" index.html
EXPOSE 80
