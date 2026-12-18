FROM httpd:2.4-alpine

# Enable proxy modules in the official httpd configuration.
RUN sed -i \
    -e 's/^#LoadModule proxy_module /LoadModule proxy_module /' \
    -e 's/^#LoadModule proxy_http_module /LoadModule proxy_http_module /' \
    /usr/local/apache2/conf/httpd.conf \
    && printf '\nInclude conf/extra/cloudds-httpd.conf\n' >> /usr/local/apache2/conf/httpd.conf

COPY apache/httpd.conf /usr/local/apache2/conf/extra/cloudds-httpd.conf
COPY apache/vhosts/cloudds.conf /usr/local/apache2/conf/extra/cloudds-vhost.conf
COPY frontend/ /usr/local/apache2/htdocs/

RUN httpd -t
EXPOSE 80
