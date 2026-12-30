# HLD: system design interviews

25 classic system designs at SDE-2 level, plus a framework guide. Each design is written the way you'd run it in a real 45-to-60-minute interview: requirements, back-of-the-envelope estimates, API, data model, a Mermaid architecture diagram, deep dives, scaling, failure handling, trade-offs, follow-up questions and a minute-by-minute plan.

**Start with [00 · How to approach a system design interview](./00-how-to-approach-hld.md).** It has the method, the estimation cheat sheet and the building blocks that every other design uses.

## How to practise

1. Read only the title. Set a 45-minute timer.
2. Design it yourself on paper or a whiteboard tool (Excalidraw works well), talking out loud.
3. Then read the file and compare. Pay most attention to the deep dives and the follow-up questions you didn't think of.
4. A week later, do it again without looking.

Diagrams use Mermaid. They render on GitHub, and in VS Code with a Mermaid preview extension.

## Designs

| # | Design |
| --- | --- |
| 00 | [How to approach a system design interview (framework, 45-minute plan, estimation cheat sheet, building blocks)](./00-how-to-approach-hld.md) |
| 01 | [URL shortener (TinyURL, bit.ly)](./01-url-shortener.md) |
| 02 | [Distributed rate limiter](./02-distributed-rate-limiter.md) |
| 03 | [Notification system (push, SMS, email)](./03-notification-system.md) |
| 04 | [Chat system (WhatsApp)](./04-chat-whatsapp.md) |
| 05 | [News feed (Facebook, LinkedIn)](./05-news-feed.md) |
| 06 | [Photo sharing (Instagram)](./06-photo-sharing-instagram.md) |
| 07 | [Video upload and streaming (YouTube)](./07-video-streaming-youtube.md) |
| 08 | [Ride hailing (Uber, Ola)](./08-ride-hailing-uber.md) |
| 09 | [Food delivery (Swiggy, Zomato)](./09-food-delivery-swiggy.md) |
| 10 | [Search autocomplete (typeahead)](./10-typeahead-autocomplete.md) |
| 11 | [Web crawler](./11-web-crawler.md) |
| 12 | [Distributed cache (Redis cluster, Memcached)](./12-distributed-cache.md) |
| 13 | [Distributed key-value store (Dynamo)](./13-key-value-store.md) |
| 14 | [Distributed message queue (Kafka)](./14-message-queue-kafka.md) |
| 15 | [Payment system (UPI, Stripe)](./15-payment-system.md) |
| 16 | [Movie ticket booking (BookMyShow)](./16-ticket-booking.md) |
| 17 | [E-commerce flash sale (Flipkart Big Billion Days)](./17-flash-sale.md) |
| 18 | [File storage and sync (Dropbox, Google Drive)](./18-file-sync-dropbox.md) |
| 19 | [Collaborative document editor (Google Docs)](./19-collaborative-editor.md) |
| 20 | [Metrics and monitoring system (Prometheus, Datadog)](./20-metrics-monitoring.md) |
| 21 | [Distributed job scheduler](./21-distributed-job-scheduler.md) |
| 22 | [Ad click aggregation (real-time analytics)](./22-ad-click-aggregation.md) |
| 23 | [Real-time gaming leaderboard](./23-gaming-leaderboard.md) |
| 24 | [LLM chat application at scale (ChatGPT-like)](./24-llm-chat-serving.md) |
| 25 | [Enterprise RAG search platform (multi-tenant)](./25-rag-enterprise-search.md) |

24 and 25 are AI system designs, useful for AI engineer interviews too.
