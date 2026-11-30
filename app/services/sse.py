import asyncio
import json
from fastapi.responses import StreamingResponse

admin_listeners: list[asyncio.Queue] = []


async def stream_orders_response() -> StreamingResponse:
    q = asyncio.Queue()
    admin_listeners.append(q)

    async def event_gen():
        try:
            while True:
                try:
                    data = await asyncio.wait_for(q.get(), timeout=15)
                    yield f"data: {json.dumps(data)}\n\n"
                except asyncio.TimeoutError:
                    yield ": heartbeat\n\n"
        finally:
            if q in admin_listeners:
                admin_listeners.remove(q)

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"},
    )


def notify_admins(order_dict: dict) -> None:
    for q in admin_listeners:
        try:
            q.put_nowait(order_dict)
        except asyncio.QueueFull:
            pass