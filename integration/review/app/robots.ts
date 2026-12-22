import originalRobots from "@/app/robots"
import { storefront } from "../runtime/discovery"

export default function robots() {
  return storefront.crawlerRules(originalRobots())
}
