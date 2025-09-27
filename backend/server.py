from fastapi import FastAPI, APIRouter, Query, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
from collections import defaultdict

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# In-memory storage for device last seen times and notification tracking
device_last_seen: Dict[str, datetime] = {}
device_notification_state: Dict[str, Dict] = defaultdict(lambda: {"last_nt": 0, "last_notification": None})

# Define Models
class Device(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    device_id: str
    name: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    last_seen: Optional[datetime] = None
    is_online: bool = False

class DeviceData(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    device_id: str
    rw: Optional[int] = None  # Raw water tank (1=full, 0=low)
    fl: Optional[int] = None  # Filter tank (1=full, 0=low)
    md: Optional[int] = None  # Mode (1=auto, 0=manual)
    sw: Optional[int] = None  # Switch/Pump (1=on, 0=off)
    nt: Optional[int] = None  # Notification trigger (1=trigger, 0=normal)
    t: Optional[float] = None  # Temperature
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Notification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    device_id: str
    message: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class DeviceStatus(BaseModel):
    device_id: str
    is_online: bool
    rw_status: str
    fl_status: str
    mode: str
    pump_status: str
    temperature: Optional[float] = None
    last_seen: Optional[datetime] = None
    md: Optional[int] = None
    sw: Optional[int] = None

def prepare_for_mongo(data):
    """Convert datetime objects to ISO strings for MongoDB storage"""
    if isinstance(data, dict):
        for key, value in data.items():
            if isinstance(value, datetime):
                data[key] = value.isoformat()
            elif isinstance(value, dict):
                data[key] = prepare_for_mongo(value)
    return data

def parse_from_mongo(item):
    """Parse datetime strings back from MongoDB"""
    if isinstance(item, dict):
        for key, value in item.items():
            if key in ['timestamp', 'created_at', 'last_seen'] and isinstance(value, str):
                try:
                    item[key] = datetime.fromisoformat(value)
                except:
                    pass
    return item

@api_router.get("/update-value")
async def update_device_value(
    device: str = Query(..., description="Device ID"),
    rw: Optional[int] = Query(None, description="Raw water tank status"),
    fl: Optional[int] = Query(None, description="Filter tank status"),
    md: Optional[int] = Query(None, description="Mode (auto/manual)"),
    sw: Optional[int] = Query(None, description="Switch/Pump status"),
    nt: Optional[int] = Query(None, description="Notification trigger"),
    t: Optional[float] = Query(None, description="Temperature")
):
    """Update device values and return current switch status"""
    try:
        current_time = datetime.now(timezone.utc)
        
        # Update device last seen time
        device_last_seen[device] = current_time
        
        # Check if device exists, create if not
        existing_device = await db.devices.find_one({"device_id": device})
        if not existing_device:
            new_device = Device(device_id=device, name=f"ESP32-{device}")
            device_dict = prepare_for_mongo(new_device.dict())
            await db.devices.insert_one(device_dict)
        
        # Update device online status and last seen
        await db.devices.update_one(
            {"device_id": device},
            {"$set": {
                "last_seen": current_time.isoformat(),
                "is_online": True
            }}
        )
        
        # Create device data record
        device_data = DeviceData(
            device_id=device,
            rw=rw,
            fl=fl,
            md=md,
            sw=sw,
            nt=nt,
            t=t
        )
        
        data_dict = prepare_for_mongo(device_data.dict())
        await db.device_data.insert_one(data_dict)
        
        # Handle notification logic
        if nt is not None:
            current_state = device_notification_state[device]
            
            # Check if nt changed from 0 to 1
            if nt == 1 and current_state["last_nt"] == 0:
                # Check if at least 1 minute has passed since last notification
                if (current_state["last_notification"] is None or 
                    current_time - current_state["last_notification"] >= timedelta(minutes=1)):
                    
                    # Create notification
                    notification_msg = f"Backwash ON, Time: {current_time.strftime('%I:%M%p')}(BD Time)"
                    notification = Notification(
                        device_id=device,
                        message=notification_msg
                    )
                    
                    notif_dict = prepare_for_mongo(notification.dict())
                    await db.notifications.insert_one(notif_dict)
                    
                    # Update notification state
                    device_notification_state[device]["last_notification"] = current_time
            
            # Update last nt state
            device_notification_state[device]["last_nt"] = nt
        
        # Get current switch status to return
        latest_data = await db.device_data.find_one(
            {"device_id": device, "md": {"$ne": None}},
            sort=[("timestamp", -1)]
        )
        
        md_status = latest_data.get("md", 0) if latest_data else 0
        sw_status = latest_data.get("sw", 0) if latest_data else 0
        
        return {
            "status": "success",
            "device_id": device,
            "md": md_status,
            "sw": sw_status,
            "timestamp": current_time.isoformat()
        }
        
    except Exception as e:
        logger.error(f"Error updating device value: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/device/{device_id}/switch")
async def update_switch_status(
    device_id: str,
    md: Optional[int] = Query(None, description="Mode setting"),
    sw: Optional[int] = Query(None, description="Switch setting")
):
    """Update device switch settings"""
    try:
        current_time = datetime.now(timezone.utc)
        
        # Create a new device data record with switch updates
        device_data = DeviceData(
            device_id=device_id,
            md=md,
            sw=sw,
            timestamp=current_time
        )
        
        data_dict = prepare_for_mongo(device_data.dict())
        await db.device_data.insert_one(data_dict)
        
        return {
            "status": "success",
            "device_id": device_id,
            "md": md,
            "sw": sw,
            "timestamp": current_time.isoformat()
        }
        
    except Exception as e:
        logger.error(f"Error updating switch status: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/devices", response_model=List[DeviceStatus])
async def get_all_devices():
    """Get all devices with their current status"""
    try:
        current_time = datetime.now(timezone.utc)
        devices = []
        
        # Get all unique device IDs
        device_ids = await db.devices.distinct("device_id")
        
        for device_id in device_ids:
            # Get latest data for each device
            latest_data = await db.device_data.find_one(
                {"device_id": device_id},
                sort=[("timestamp", -1)]
            )
            
            device_info = await db.devices.find_one({"device_id": device_id})
            
            if latest_data:
                latest_data = parse_from_mongo(latest_data)
            if device_info:
                device_info = parse_from_mongo(device_info)
            
            # Check online status (30 second timeout)
            is_online = False
            last_seen = None
            
            if device_id in device_last_seen:
                last_seen = device_last_seen[device_id]
                is_online = (current_time - last_seen).total_seconds() < 30
            elif device_info and device_info.get('last_seen'):
                last_seen = device_info['last_seen']
                if isinstance(last_seen, str):
                    last_seen = datetime.fromisoformat(last_seen)
                is_online = (current_time - last_seen).total_seconds() < 30
            
            # Update device online status in database
            await db.devices.update_one(
                {"device_id": device_id},
                {"$set": {"is_online": is_online}}
            )
            
            # Build status
            rw_val = latest_data.get("rw") if latest_data else None
            fl_val = latest_data.get("fl") if latest_data else None
            md_val = latest_data.get("md") if latest_data else None
            sw_val = latest_data.get("sw") if latest_data else None
            temp_val = latest_data.get("t") if latest_data else None
            
            device_status = DeviceStatus(
                device_id=device_id,
                is_online=is_online,
                rw_status="RW Tank full" if rw_val == 1 else "RW Tank low" if rw_val == 0 else "Unknown",
                fl_status="Filter Tank full" if fl_val == 1 else "Filter Tank low" if fl_val == 0 else "Unknown",
                mode="Mode = Auto" if md_val == 1 else "Mode = Manual" if md_val == 0 else "Unknown",
                pump_status="Pump On" if sw_val == 1 else "Pump Off" if sw_val == 0 else "Unknown",
                temperature=temp_val,
                last_seen=last_seen,
                md=md_val,
                sw=sw_val
            )
            
            devices.append(device_status)
        
        return devices
        
    except Exception as e:
        logger.error(f"Error getting devices: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/device/{device_id}")
async def get_device_status(device_id: str):
    """Get specific device status"""
    try:
        current_time = datetime.now(timezone.utc)
        
        # Get latest data for device
        latest_data = await db.device_data.find_one(
            {"device_id": device_id},
            sort=[("timestamp", -1)]
        )
        
        device_info = await db.devices.find_one({"device_id": device_id})
        
        if not device_info:
            raise HTTPException(status_code=404, detail="Device not found")
        
        if latest_data:
            latest_data = parse_from_mongo(latest_data)
        device_info = parse_from_mongo(device_info)
        
        # Check online status
        is_online = False
        last_seen = None
        
        if device_id in device_last_seen:
            last_seen = device_last_seen[device_id]
            is_online = (current_time - last_seen).total_seconds() < 30
        elif device_info.get('last_seen'):
            last_seen = device_info['last_seen']
            if isinstance(last_seen, str):
                last_seen = datetime.fromisoformat(last_seen)
            is_online = (current_time - last_seen).total_seconds() < 30
        
        # Build status
        rw_val = latest_data.get("rw") if latest_data else None
        fl_val = latest_data.get("fl") if latest_data else None
        md_val = latest_data.get("md") if latest_data else None
        sw_val = latest_data.get("sw") if latest_data else None
        temp_val = latest_data.get("t") if latest_data else None
        
        return {
            "device_id": device_id,
            "is_online": is_online,
            "rw_status": "RW Tank full" if rw_val == 1 else "RW Tank low" if rw_val == 0 else "Unknown",
            "fl_status": "Filter Tank full" if fl_val == 1 else "Filter Tank low" if fl_val == 0 else "Unknown",
            "mode": "Mode = Auto" if md_val == 1 else "Mode = Manual" if md_val == 0 else "Unknown",
            "pump_status": "Pump On" if sw_val == 1 else "Pump Off" if sw_val == 0 else "Unknown",
            "temperature": temp_val,
            "last_seen": last_seen.isoformat() if last_seen else None,
            "md": md_val,
            "sw": sw_val,
            "rw": rw_val,
            "fl": fl_val
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting device status: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/notifications/{device_id}")
async def get_device_notifications(device_id: str, limit: int = 100):
    """Get notifications for a specific device (last 30 days)"""
    try:
        thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)
        
        notifications = await db.notifications.find(
            {
                "device_id": device_id,
                "timestamp": {"$gte": thirty_days_ago.isoformat()}
            }
        ).sort("timestamp", -1).limit(limit).to_list(length=None)
        
        # Clean up notifications by removing ObjectId and parsing dates
        cleaned_notifications = []
        for notif in notifications:
            clean_notif = {
                "id": str(notif.get("_id", notif.get("id", ""))),
                "device_id": notif.get("device_id", ""),
                "message": notif.get("message", ""),
                "timestamp": notif.get("timestamp", "")
            }
            if isinstance(clean_notif["timestamp"], str):
                try:
                    clean_notif["timestamp"] = datetime.fromisoformat(clean_notif["timestamp"])
                except:
                    pass
            cleaned_notifications.append(clean_notif)
        
        return cleaned_notifications
        
    except Exception as e:
        logger.error(f"Error getting notifications: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/notifications")
async def get_all_notifications(limit: int = 200):
    """Get all notifications (last 30 days)"""
    try:
        thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)
        
        notifications = await db.notifications.find(
            {"timestamp": {"$gte": thirty_days_ago.isoformat()}}
        ).sort("timestamp", -1).limit(limit).to_list(length=None)
        
        # Clean up notifications by removing ObjectId and parsing dates
        cleaned_notifications = []
        for notif in notifications:
            clean_notif = {
                "id": str(notif.get("_id", notif.get("id", ""))),
                "device_id": notif.get("device_id", ""),
                "message": notif.get("message", ""),
                "timestamp": notif.get("timestamp", "")
            }
            if isinstance(clean_notif["timestamp"], str):
                try:
                    clean_notif["timestamp"] = datetime.fromisoformat(clean_notif["timestamp"])
                except:
                    pass
            cleaned_notifications.append(clean_notif)
        
        return cleaned_notifications
        
    except Exception as e:
        logger.error(f"Error getting all notifications: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.delete("/notifications/cleanup")
async def cleanup_old_notifications():
    """Clean up notifications older than 30 days"""
    try:
        thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)
        
        result = await db.notifications.delete_many(
            {"timestamp": {"$lt": thirty_days_ago.isoformat()}}
        )
        
        return {
            "status": "success",
            "deleted_count": result.deleted_count
        }
        
    except Exception as e:
        logger.error(f"Error cleaning up notifications: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()