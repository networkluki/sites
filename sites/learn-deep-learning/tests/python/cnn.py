import torch
import torch.nn.functional as F
from torch import nn

image = torch.zeros(1, 1, 5, 5)          # batch, channels, height, width
image[0, 0, :, 3:] = 1.0                 # dark on the left, bright on the right
sobel = torch.tensor([[-1.0, 0.0, 1.0], [-2.0, 0.0, 2.0], [-1.0, 0.0, 1.0]]).reshape(1, 1, 3, 3)
print(F.conv2d(image, sobel)[0, 0])      # large where the brightness changes

x = torch.zeros(8, 3, 32, 32)            # 8 colour images of 32 x 32 pixels
conv = nn.Conv2d(in_channels=3, out_channels=16, kernel_size=3, stride=1, padding=1)
pool = nn.MaxPool2d(kernel_size=2)
print(conv(x).shape)                     # (32 + 2*1 - 3) / 1 + 1 = 32
print(pool(conv(x)).shape)               # (32 - 2) / 2 + 1 = 16
print(sum(p.numel() for p in conv.parameters()))   # 16 * (3*3*3) weights + 16 biases
