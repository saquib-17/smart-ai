import { Request, Response, NextFunction } from 'express';
import { geofenceService, GeofenceService } from './geofence.service';

export class GeofenceController {
  constructor(private service: GeofenceService = geofenceService) {}

  verifyGps = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.verifySessionGeofence(req.institutionId!, req.body);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const geofenceController = new GeofenceController();
