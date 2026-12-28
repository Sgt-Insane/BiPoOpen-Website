variable "REGISTRY" { default = "ghcr.io/sweckeuw/bipoopen" }
# Mehrere mit Komma getrennt
variable "TAGS" { default = "dev" }

group "default" { targets = ["image"] }

target "image" {
  name       = service
  matrix     = { service = ["web", "knecht", "admin", "api", "proxy"] }
  context    = "."
  dockerfile = "infra/Dockerfile"
  target     = service
  tags       = [for tag in split(",", TAGS) : "${REGISTRY}/${service}:${tag}"]
  # Ordnet die Images in GitHub diesem Repository zu
  labels     = { "org.opencontainers.image.source" = "https://github.com/SweckEUW/BiPoOpen-Website" }
}
