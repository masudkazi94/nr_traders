import asyncio
import json
from fastapi.responses import StreamingResponse

# each listener = (event_loop, queue)
admin_listeners: list[tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = []


async def stream_orders_response() -> StreamingResponse:
    loop = asyncio.get_running_loop()
    q: asyncio.Queue = asyncio.Queue()
    entry = (loop, q)
    admin_listeners.append(entry)

    async def event_gen():
        try:
            while True:
                try:
                    data = await asyncio.wait_for(q.get(), timeout=15)
                    yield f"data: {json.dumps(data)}\n\n"
                except asyncio.TimeoutError:
                    yield ": heartbeat\n\n"
        finally:
            if entry in admin_listeners:
                admin_listeners.remove(entry)

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"},
    )


def notify_admins(order_dict: dict) -> None:
    """Called from normal (threadpool) routes, so hand the message to the event loop safely."""
    for loop, q in list(admin_listeners):
        try:
            loop.call_soon_threadsafe(q.put_nowait, order_dict)
        except RuntimeError:
            pass