import { attendanceSessionRepository } from '../../sessions/attendance-session.repository';
import { AppError } from '../../../../middleware/error-handler';
import { VerifyGpsDto } from './geofence.validation';

export interface GeofenceVerificationResult {
  isWithinGeofence: boolean;
  distanceMeters: number;
  allowedRadiusMeters: number;
  sessionCoordinates: {
    latitude: number;
    longitude: number;
  };
}

export class GeofenceService {
  public static readonly EARTH_RADIUS_METERS = 6371000;

  /**
   * Calculates the great-circle distance between two points on Earth (WGS84) in meters
   * using the Haversine formula.
   */
  calculateHaversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const toRad = (degrees: number) => (degrees * Math.PI) / 180;

    const phi1 = toRad(lat1);
    const phi2 = toRad(lat2);
    const deltaPhi = toRad(lat2 - lat1);
    const deltaLambda = toRad(lon2 - lon1);

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    const distance = GeofenceService.EARTH_RADIUS_METERS * c;
    return Math.round(distance * 100) / 100;
  }

  /**
   * Validates client coordinates against the authoritative geofence of the session.
   * Authoritative session coordinates and radius are loaded exclusively from the database.
   */
  async verifySessionGeofence(
    institutionId: string,
    dto: VerifyGpsDto
  ): Promise<GeofenceVerificationResult> {
    const session = await attendanceSessionRepository.findById(
      institutionId,
      dto.attendanceSessionId
    );
    if (!session) {
      throw AppError.notFound(
        'Attendance session not found in this institution',
        'SESSION_NOT_FOUND'
      );
    }

    if (
      session.geofenceLatitude === null ||
      session.geofenceLongitude === null ||
      session.geofenceLatitude === undefined ||
      session.geofenceLongitude === undefined
    ) {
      throw AppError.badRequest(
        'Attendance session does not have authoritative geofence coordinates configured',
        'SESSION_GEOFENCE_NOT_CONFIGURED'
      );
    }

    const distanceMeters = this.calculateHaversineDistance(
      dto.latitude,
      dto.longitude,
      session.geofenceLatitude,
      session.geofenceLongitude
    );

    const allowedRadiusMeters = session.geofenceRadius ?? 35.0;
    const isWithinGeofence = distanceMeters <= allowedRadiusMeters;

    return {
      isWithinGeofence,
      distanceMeters,
      allowedRadiusMeters,
      sessionCoordinates: {
        latitude: session.geofenceLatitude,
        longitude: session.geofenceLongitude,
      },
    };
  }
}

export const geofenceService = new GeofenceService();
