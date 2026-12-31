variable "REGISTRY" { default = "ghcr.io/sweckeuw/bipoopen" }
# Mehrere mit Komma getrennt
variable "TAGS" { default = "dev" }
variable "REVISION" { default = "" }

group "default" { targets = ["image"] }

target "image" {
  name       = service
  matrix     = { service = ["web", "knecht", "admin", "api", "worker", "proxy"] }
  context    = "."
  dockerfile = "infra/Dockerfile"
  target     = service
  tags       = [for tag in split(",", TAGS) : "${REGISTRY}/${service}:${tag}"]
  labels = {
    # Ordnet die Images in GitHub diesem Repository zu
    "org.opencontainers.image.source" = "https://github.com/SweckEUW/BiPoOpen-Website"
    # Von diesem Commit holt der Server die passende Compose-Datei
    "org.opencontainers.image.revision" = REVISION
  }
}
