# Start from a small Linux image that already has the nginx web server
FROM nginx:alpine

# Copy our page into the folder nginx serves files from
COPY index.html /usr/share/nginx/html/index.html

# Document that the container listens on port 80
# (this does not open the port; "docker run -p" does that)
EXPOSE 80

# No CMD needed: the nginx image already starts the server for us
