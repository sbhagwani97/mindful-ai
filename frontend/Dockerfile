FROM nginx:1.25-alpine

# Copy frontend files to Nginx serve directory
COPY . /usr/share/nginx/html/

# Copy custom Nginx config if needed
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port 80
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"] 